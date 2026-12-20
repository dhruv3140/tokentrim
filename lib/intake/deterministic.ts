/**
 * Rule-based intake. This is what runs when the LLM is unavailable, over
 * budget, or returns something that fails validation. It is deliberately
 * simple and honest: every field it fills is marked as inferred so the user
 * can correct it before any cost is calculated.
 */
import type { IntakeLine } from "./schema";
import type { ProviderId, QualityRequirement, TaskType } from "../pricing";

const NOUNS =
  /(chats?|tickets?|requests?|calls?|queries|messages?|docs?|documents?|items?|records?|emails?|conversations?|prompts?|jobs?|runs?|articles?|reviews?|pages?|transcripts?)/i;

const PERIOD_DAILY = /(nightly|daily|every night|every day|per day|a day|\/day|each night)/i;
const PERIOD_WEEKLY = /(weekly|per week|a week|\/week|each week)/i;
const PERIOD_MONTHLY = /(per month|a month|\/month|monthly|each month)/i;

const TASK_HINTS: Array<[RegExp, TaskType]> = [
  [/agent|multi[- ]step|tool[- ]call|workflow|orchestrat/i, "agentic"],
  [/classif|tag|label|categor|extract|parse|route|moderat/i, "classification"],
  [/summar|digest|brief|tl;?dr|condense/i, "summarisation"],
  [/code|coding|program|refactor|unit test|sql|function/i, "code"],
  [/rag|retriev|knowledge base|semantic search|q&a|question answer|support bot|chatbot|chat/i, "chat"],
];

const MODEL_HINTS: Array<[RegExp, ProviderId, string]> = [
  [/gpt-?6\.3|astra/i, "openai", "gpt-6.3-astra"],
  [/gpt-?6\.2|sol\b/i, "openai", "gpt-6.2-sol"],
  [/gpt-?6|luna/i, "openai", "gpt-6-luna"],
  [/gpt-?4|gpt-?5|openai|chatgpt/i, "openai", "gpt-6.2-sol"],
  [/fable/i, "anthropic", "claude-fable-5.2"],
  [/sonnet|claude/i, "anthropic", "claude-sonnet-5.5"],
  [/haiku/i, "anthropic", "claude-haiku-5.5"],
  [/carbon/i, "google", "gemini-4-carbon"],
  [/gemini|bard/i, "google", "gemini-3.8-flash"],
  [/large\s*4|mistral large/i, "mistral", "mistral-large-4"],
  [/mistral|small\s*4/i, "mistral", "mistral-small-4"],
  [/ministral/i, "mistral", "ministral-3-8b"],
  [/deepseek/i, "deepseek", "deepseek-v4-pro"],
  [/qwen/i, "together", "qwen3.8-flash"],
  [/llama|muse|open[- ]weight|groq|together/i, "together", "muse-spark-open-816b"],
];

const QUALITY_HINTS: Array<[RegExp, QualityRequirement]> = [
  [/must stay frontier|frontier|state[- ]of[- ]the[- ]art|highest quality|best model|can'?t drop quality/i, "frontier"],
  [/cheapest|cost[- ]sensitive|as cheap|budget|price matters/i, "cheapest"],
  [/good enough|fine\b|doesn'?t matter|any decent/i, "good_enough"],
];

export const DEFAULT_TOKENS: Record<TaskType, { input: number; output: number }> = {
  chat: { input: 900, output: 250 },
  classification: { input: 700, output: 25 },
  summarisation: { input: 4000, output: 300 },
  code: { input: 1200, output: 600 },
  rag: { input: 3000, output: 400 },
  agentic: { input: 2000, output: 500 },
};

const INFERRED_FIELDS = [
  "requestsPerMonth",
  "inputTokens",
  "outputTokens",
  "taskType",
  "quality",
  "cacheableShare",
  "batchShare",
];

function parseMagnitude(raw: string, suffix?: string): number {
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value)) return 0;
  const s = (suffix ?? "").toLowerCase();
  if (s === "k" || s === "thousand") return value * 1_000;
  if (s === "m" || s === "million") return value * 1_000_000;
  // Indian numbering, because the people describing these workloads use it.
  if (s === "lakh" || s === "lakhs" || s === "lac" || s === "lacs") return value * 100_000;
  if (s === "crore" || s === "crores" || s === "cr") return value * 10_000_000;
  return value;
}

function splitSegments(text: string): string[] {
  return text
    .split(/\n+|;\s*|(?:\s+and\s+(?=(?:we|a|an|the|also|then)\b))|(?:\s+plus\s+)|(?<=\.)\s+(?=[A-Z])/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

function detectVolume(segment: string): { requestsPerMonth: number; found: boolean } {
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(crores?|crore|lakhs?|lakh|lacs?|lac|thousand|million|k|m|cr)?/gi;
  let match: RegExpExecArray | null;
  let best: { base: number; after: string; distance: number } | null = null;

  while ((match = re.exec(segment)) !== null) {
    // Skip version numbers such as "GPT-4-class" or "v3".
    const before = segment[match.index - 1] ?? "";
    if (before === "-" || before === ".") continue;
    const after = segment.slice(match.index + match[0].length, match.index + match[0].length + 45);
    const noun = after.match(NOUNS);
    if (!noun) continue;
    const base = parseMagnitude(match[1], match[2]);
    if (base <= 0) continue;
    const distance = noun.index ?? 99;
    if (!best || distance < best.distance) best = { base, after, distance };
  }

  if (!best) return { requestsPerMonth: 10_000, found: false };
  const scope = best.after + " " + segment;
  // An explicit "a month" wins over a stray "nightly": the volume is monthly and
  // the job timing describes when it runs, not how many times. Without this,
  // "1 crore requests a month, nightly" multiplies by 30 and overstates by 30x.
  if (PERIOD_MONTHLY.test(scope)) return { requestsPerMonth: Math.round(best.base), found: true };
  if (PERIOD_DAILY.test(scope)) return { requestsPerMonth: Math.round(best.base * 30), found: true };
  if (PERIOD_WEEKLY.test(scope)) return { requestsPerMonth: Math.round((best.base * 52) / 12), found: true };
  return { requestsPerMonth: Math.round(best.base), found: true };
}

function detectTask(segment: string): TaskType {
  for (const [re, task] of TASK_HINTS) if (re.test(segment)) return task;
  return "chat";
}

function detectQuality(segment: string): QualityRequirement {
  for (const [re, quality] of QUALITY_HINTS) if (re.test(segment)) return quality;
  return "good_enough";
}

function detectModel(segment: string): { provider: ProviderId; modelId: string } {
  for (const [re, provider, modelId] of MODEL_HINTS) {
    if (re.test(segment)) return { provider, modelId };
  }
  return { provider: "openai", modelId: "gpt-6.2-sol" };
}

export function deterministicIntake(text: string): IntakeLine[] {
  const segments = splitSegments(text);
  const source = segments.length ? segments : [text];

  return source.slice(0, 6).map((segment, index) => {
    const taskType = detectTask(segment);
    const quality = detectQuality(segment);
    const { provider, modelId } = detectModel(segment);
    const { requestsPerMonth, found } = detectVolume(segment);
    const defaults = DEFAULT_TOKENS[taskType];

    const longPrompt = /long (system )?prompt|long context|large prompt|big system message|shared context/i.test(segment);
    const shortPrompt = /short prompt|tiny prompt|brief prompt/i.test(segment);
    const inputTokens = Math.round(
      defaults.input * (longPrompt ? 3 : 1) * (shortPrompt ? 0.5 : 1),
    );
    const cacheableShare = longPrompt ? 0.6 : /system prompt/i.test(segment) ? 0.3 : 0;
    const batchShare = /nightly|batch|async|offline|not real[- ]time|can wait|bulk|backfill|cron/i.test(
      segment,
    )
      ? 0.9
      : 0;

    const inferred = INFERRED_FIELDS.filter((f) => !(f === "requestsPerMonth" && found));

    return {
      label: `${taskType === "chat" ? "Chat" : taskType.charAt(0).toUpperCase() + taskType.slice(1)} line ${index + 1}`,
      provider,
      modelId,
      requestsPerMonth,
      inputTokens,
      outputTokens: defaults.output,
      taskType,
      quality,
      cacheableShare,
      batchShare,
      inferred,
    };
  });
}
