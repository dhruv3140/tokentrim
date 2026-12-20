/**
 * Intake orchestrator: AI first when a key exists, rule-based parser always
 * available as the fallback. Any failure (timeout, HTTP error, invalid JSON,
 * schema violation, unknown model) degrades to the deterministic path with a
 * message the user can see, never to a broken form.
 */
import { deterministicIntake } from "./deterministic";
import { configuredProvider, type IntakeProvider } from "./llm";
import { parseIntakeJSON, type IntakeLine } from "./schema";

export const MAX_INTAKE_CHARS = 1200;
export const INTAKE_TIMEOUT_MS = 12_000;

export interface IntakeOutcome {
  lines: IntakeLine[];
  source: "llm" | "rule-based";
  notice: string | null;
  providerName: string | null;
}

export interface IntakeOptions {
  provider?: IntakeProvider | null;
  timeoutMs?: number;
  /** Called before an LLM request; returning false means "over budget, skip AI". */
  allowLlm?: () => Promise<boolean> | boolean;
}

export async function extractWorkload(
  text: string,
  options: IntakeOptions = {},
): Promise<IntakeOutcome> {
  const trimmed = text.trim().slice(0, MAX_INTAKE_CHARS);
  const ruleBased = (notice: string | null, providerName: string | null = null): IntakeOutcome => {
    const parsed = parseIntakeJSON(JSON.stringify({ lines: deterministicIntake(trimmed) }));
    if (!parsed.ok) {
      throw new Error(`rule-based intake produced invalid payload: ${parsed.error}`);
    }
    return { lines: parsed.payload.lines, source: "rule-based", notice, providerName };
  };

  const provider = options.provider === undefined ? configuredProvider() : options.provider;
  if (!provider) {
    return ruleBased(
      "AI intake is switched off in this deployment, so we used the rule-based parser. Check the highlighted fields before calculating.",
    );
  }

  if (options.allowLlm) {
    const allowed = await options.allowLlm();
    if (!allowed) {
      return ruleBased(
        "The daily AI budget for this tool is used up, so we used the rule-based parser. It works offline and costs nothing.",
        provider.name,
      );
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? INTAKE_TIMEOUT_MS);
  try {
    const raw = await provider.extract(trimmed, controller.signal);
    const parsed = parseIntakeJSON(raw);
    if (!parsed.ok) {
      if (parsed.error === "no-lines") {
        return ruleBased(
          "The AI intake could not find a workload in that description, so we parsed it with rules instead.",
          provider.name,
        );
      }
      return ruleBased(
        `The AI intake returned something we could not use (${parsed.error}), so we parsed your description with rules instead.`,
        provider.name,
      );
    }
    if (parsed.payload.lines.length === 0) {
      return ruleBased(
        "The AI intake could not find a workload in that description, so we parsed it with rules instead.",
        provider.name,
      );
    }
    return {
      lines: parsed.payload.lines,
      source: "llm",
      notice: parsed.warnings.length ? parsed.warnings.join(" ") : null,
      providerName: provider.name,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown";
    const timedOut = reason.toLowerCase().includes("abort");
    return ruleBased(
      timedOut
        ? "The AI intake timed out, so we parsed your description with rules instead."
        : "The AI intake is unavailable right now, so we parsed your description with rules instead.",
      provider.name,
    );
  } finally {
    clearTimeout(timer);
  }
}
