/**
 * Price book for the Meterline-compatible cost engine.
 *
 * Every number in this file traces to an official pricing page listed in
 * PRICING_SOURCES.md. All prices are USD per 1,000,000 tokens unless a model
 * sets `cacheWrite` or `batchMultiplier`, which are documented in the same file.
 *
 * Checked on 2026-12-17. Do not edit a price without updating PRICING_SOURCES.md.
 */

export type TaskType =
  | "chat"
  | "classification"
  | "summarisation"
  | "code"
  | "rag"
  | "agentic";

export type QualityRequirement = "frontier" | "good_enough" | "cheapest";

/** 3 = frontier class, 2 = mid tier, 1 = small / cheap tier. */
export type Tier = 1 | 2 | 3;

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "together";

export const TASK_TYPES: TaskType[] = [
  "chat",
  "classification",
  "summarisation",
  "code",
  "rag",
  "agentic",
];

export const TASK_LABELS: Record<TaskType, string> = {
  chat: "Chat assistant",
  classification: "Classification / extraction",
  summarisation: "Summarisation",
  code: "Code generation",
  rag: "RAG / Q&A",
  agentic: "Agentic / multi-step",
};

export const QUALITY_LABELS: Record<QualityRequirement, string> = {
  frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest: "Cheapest that works",
};

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google (Gemini)",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  together: "Together (open weights)",
};

export interface ModelPricing {
  /** USD per 1M input tokens. */
  input: number;
  /** USD per 1M output tokens. */
  output: number;
  /** USD per 1M cached input tokens, or null when the provider publishes none. */
  cacheRead: number | null;
  /** USD per 1M tokens written to cache, or null when writing is free / unpublished. */
  cacheWrite: number | null;
  /** Multiplier applied to the standard price for batch traffic (0.5 = 50% off). */
  batchMultiplier: number | null;
}

export interface Model {
  id: string;
  provider: ProviderId;
  name: string;
  openWeight: boolean;
  tiers: Record<TaskType, Tier>;
  pricing: ModelPricing;
  sourceUrl: string;
  notes?: string;
  /** Announced price change we already know about, surfaced in the UI. */
  priceChange?: { effectiveFrom: string; input: number; output: number; cacheRead: number | null };
}

export const PRICING_CHECKED_ON = "2026-12-17";

export const MODELS: Model[] = [
  {
    id: "gpt-6.3-astra",
    provider: "openai",
    name: "GPT-6.3 Astra",
    openWeight: false,
    tiers: { chat: 3, classification: 3, summarisation: 3, code: 3, rag: 3, agentic: 3 },
    pricing: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10, batchMultiplier: 0.5 },
    sourceUrl: "https://platform.openai.com/docs/pricing",
  },
  {
    id: "gpt-6.2-sol",
    provider: "openai",
    name: "GPT-6.2 Sol",
    openWeight: false,
    tiers: { chat: 2, classification: 3, summarisation: 3, code: 2, rag: 3, agentic: 2 },
    pricing: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5, batchMultiplier: 0.5 },
    sourceUrl: "https://platform.openai.com/docs/pricing",
  },
  {
    id: "gpt-6-luna",
    provider: "openai",
    name: "GPT-6 Luna",
    openWeight: false,
    tiers: { chat: 1, classification: 2, summarisation: 1, code: 1, rag: 1, agentic: 1 },
    pricing: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125, batchMultiplier: 0.5 },
    sourceUrl: "https://platform.openai.com/docs/pricing",
  },
  {
    id: "claude-fable-5.2",
    provider: "anthropic",
    name: "Claude Fable 5.2",
    openWeight: false,
    tiers: { chat: 3, classification: 3, summarisation: 3, code: 3, rag: 3, agentic: 3 },
    pricing: { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10, batchMultiplier: 0.5 },
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
  },
  {
    id: "claude-sonnet-5.5",
    provider: "anthropic",
    name: "Claude Sonnet 5.5",
    openWeight: false,
    tiers: { chat: 2, classification: 3, summarisation: 3, code: 2, rag: 3, agentic: 2 },
    pricing: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5, batchMultiplier: 0.5 },
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
  },
  {
    id: "claude-haiku-5.5",
    provider: "anthropic",
    name: "Claude Haiku 5.5",
    openWeight: false,
    tiers: { chat: 1, classification: 2, summarisation: 2, code: 1, rag: 2, agentic: 1 },
    pricing: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125, batchMultiplier: 0.5 },
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    notes: "Prices shown are for prompts up to 100,000 tokens.",
  },
  {
    id: "gemini-4-carbon",
    provider: "google",
    name: "Gemini 4 Carbon",
    openWeight: false,
    tiers: { chat: 3, classification: 3, summarisation: 3, code: 3, rag: 3, agentic: 3 },
    pricing: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 0, batchMultiplier: 0.5 },
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Implicit caching only; Google charges no cache write premium on these models.",
  },
  {
    id: "gemini-3.8-flash",
    provider: "google",
    name: "Gemini 3.8 Flash",
    openWeight: false,
    tiers: { chat: 2, classification: 3, summarisation: 2, code: 2, rag: 3, agentic: 2 },
    pricing: { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0, batchMultiplier: 0.5 },
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Promotional price through 2026-12-31; doubles on 2027-01-01.",
    priceChange: { effectiveFrom: "2027-01-01", input: 1.5, output: 7.5, cacheRead: 0.15 },
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "google",
    name: "Gemini 3.5 Flash-Lite",
    openWeight: false,
    tiers: { chat: 1, classification: 2, summarisation: 1, code: 1, rag: 1, agentic: 1 },
    pricing: { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0, batchMultiplier: 0.5 },
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
  },
  {
    id: "mistral-large-4",
    provider: "mistral",
    name: "Mistral Large 4",
    openWeight: false,
    tiers: { chat: 3, classification: 3, summarisation: 3, code: 3, rag: 3, agentic: 3 },
    pricing: { input: 0.7, output: 2.1, cacheRead: 0.07, cacheWrite: 0, batchMultiplier: 0.5 },
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
  },
  {
    id: "mistral-small-4",
    provider: "mistral",
    name: "Mistral Small 4",
    openWeight: false,
    tiers: { chat: 2, classification: 2, summarisation: 2, code: 2, rag: 2, agentic: 1 },
    pricing: { input: 0.15, output: 0.6, cacheRead: null, cacheWrite: null, batchMultiplier: 0.5 },
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
  },
  {
    id: "ministral-3-8b",
    provider: "mistral",
    name: "Ministral 3 (8B)",
    openWeight: true,
    tiers: { chat: 1, classification: 1, summarisation: 1, code: 1, rag: 1, agentic: 1 },
    pricing: { input: 0.15, output: 0.15, cacheRead: null, cacheWrite: null, batchMultiplier: 0.5 },
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
  },
  {
    id: "deepseek-v4-pro",
    provider: "deepseek",
    name: "DeepSeek V4 Pro",
    openWeight: true,
    tiers: { chat: 3, classification: 3, summarisation: 3, code: 3, rag: 3, agentic: 3 },
    pricing: { input: 1.32, output: 3.96, cacheRead: 0.044, cacheWrite: 0, batchMultiplier: null },
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    notes: "Peak-hour rates. Off-peak is half price (weekends and outside 01:00-04:00 / 06:00-10:00 UTC on weekdays).",
  },
  {
    id: "deepseek-flash",
    provider: "deepseek",
    name: "DeepSeek V4.1 Flash",
    openWeight: true,
    tiers: { chat: 1, classification: 2, summarisation: 2, code: 1, rag: 2, agentic: 1 },
    pricing: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0, batchMultiplier: null },
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    notes: "Peak-hour rates. Off-peak is half price.",
  },
  {
    id: "muse-spark-open-816b",
    provider: "together",
    name: "Muse Spark Open 816B",
    openWeight: true,
    tiers: { chat: 3, classification: 3, summarisation: 3, code: 2, rag: 3, agentic: 2 },
    pricing: { input: 1.25, output: 4.25, cacheRead: 0.15, cacheWrite: 0, batchMultiplier: null },
    sourceUrl: "https://www.together.ai/pricing",
  },
  {
    id: "qwen3.8-flash",
    provider: "together",
    name: "Qwen3.8 Flash",
    openWeight: true,
    tiers: { chat: 2, classification: 3, summarisation: 2, code: 2, rag: 2, agentic: 2 },
    pricing: { input: 0.15, output: 0.47, cacheRead: null, cacheWrite: null, batchMultiplier: null },
    sourceUrl: "https://www.together.ai/pricing",
  },
  {
    id: "qwen3.5-9b",
    provider: "together",
    name: "Qwen3.5 9B",
    openWeight: true,
    tiers: { chat: 1, classification: 1, summarisation: 1, code: 1, rag: 1, agentic: 1 },
    pricing: { input: 0.17, output: 0.25, cacheRead: null, cacheWrite: null, batchMultiplier: null },
    sourceUrl: "https://www.together.ai/pricing",
  },
];

export const MODELS_BY_ID: Record<string, Model> = Object.fromEntries(
  MODELS.map((m) => [m.id, m]),
);

export function getModel(id: string): Model | undefined {
  return MODELS_BY_ID[id];
}

export function modelsByProvider(provider: ProviderId): Model[] {
  return MODELS.filter((m) => m.provider === provider);
}

/** Minimum tier a task type needs regardless of how the user answered the quality question. */
export const TASK_FLOOR: Record<TaskType, Tier> = {
  chat: 1,
  classification: 1,
  summarisation: 1,
  code: 2,
  rag: 1,
  agentic: 2,
};

export const QUALITY_TIER: Record<QualityRequirement, Tier> = {
  frontier: 3,
  good_enough: 2,
  cheapest: 1,
};
