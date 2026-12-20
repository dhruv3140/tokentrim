/**
 * The contract between the intake (AI or rule based) and the rest of the app.
 * Nothing reaches the cost engine without passing through here first.
 */
import { z } from "zod";
import { TASK_TYPES, getModel, type TaskType } from "../pricing";

export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "together",
] as const;

export const TASK_TYPE_VALUES = TASK_TYPES as [TaskType, ...TaskType[]];

export const intakeLineSchema = z.object({
  label: z.string().trim().min(1).max(80),
  provider: z.enum(PROVIDER_IDS),
  modelId: z.string().trim().min(1).max(64),
  requestsPerMonth: z.number().finite().positive().max(500_000_000),
  inputTokens: z.number().finite().positive().max(2_000_000),
  outputTokens: z.number().finite().nonnegative().max(2_000_000),
  taskType: z.enum(TASK_TYPE_VALUES),
  quality: z.enum(["frontier", "good_enough", "cheapest"]),
  cacheableShare: z.number().min(0).max(1),
  batchShare: z.number().min(0).max(1),
  inferred: z.array(z.string().max(40)).max(20).default([]),
});

export const intakePayloadSchema = z.object({
  lines: z.array(intakeLineSchema).min(1).max(6),
  summary: z.string().max(240).optional(),
});

export type IntakeLine = z.infer<typeof intakeLineSchema>;
export type IntakePayload = z.infer<typeof intakePayloadSchema>;

export type ValidationResult =
  | { ok: true; payload: IntakePayload; warnings: string[] }
  | { ok: false; error: string };

function stripFences(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first > 0 || last < text.length - 1) {
    if (first >= 0 && last > first) text = text.slice(first, last + 1);
  }
  return text;
}

/**
 * Validate whatever the intake produced. Returns a typed payload or a plain
 * error string the UI can show next to the manual form.
 */
export function validateIntakePayload(raw: unknown): ValidationResult {
  // "There is no workload in this text" is a valid answer from the model, not a
  // malformed payload, so it gets its own code instead of a schema error.
  const maybeLines = (raw as { lines?: unknown } | null)?.lines;
  if (Array.isArray(maybeLines) && maybeLines.length === 0) {
    return { ok: false, error: "no-lines" };
  }
  const parsed = intakePayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first?.path.join(".") ?? "payload";
    return { ok: false, error: `${path}: ${first?.message ?? "invalid"}` };
  }
  const warnings: string[] = [];
  const lines = parsed.data.lines.map((line) => {
    const model = getModel(line.modelId);
    if (!model) {
      throw new Error(`unknown-model:${line.modelId}`);
    }
    if (model.provider !== line.provider) {
      warnings.push(`Corrected provider for ${model.name} to ${model.provider}.`);
      return { ...line, provider: model.provider };
    }
    return line;
  });
  return { ok: true, payload: { ...parsed.data, lines }, warnings };
}

/** Parse a JSON string from a model response, then validate it. */
export function parseIntakeJSON(raw: string): ValidationResult {
  let json: unknown;
  try {
    json = JSON.parse(stripFences(raw));
  } catch {
    return { ok: false, error: "intake-invalid-json" };
  }
  try {
    return validateIntakePayload(json);
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid";
    if (message.startsWith("unknown-model:")) {
      return { ok: false, error: `unknown-model:${message.split(":")[1]}` };
    }
    return { ok: false, error: "intake-invalid-payload" };
  }
}
