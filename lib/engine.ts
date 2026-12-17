/**
 * Deterministic cost engine.
 *
 * Levers are applied in a fixed order and each one is measured against the
 * running total, so `baseline - optimised` always equals the sum of the lever
 * contributions. That is the property the tests pin down.
 *
 *   1. Downgrade  - switch to the cheapest model that meets the quality bar.
 *                   First, because it resets the price basis for every lever
 *                   after it: caching savings on a model you just replaced are
 *                   not real money.
 *   2. Caching    - on the model you actually end up on, using its own cache
 *                   read and cache write prices.
 *   3. Batch      - on the share of traffic that can wait 24h, at that model's
 *                   batch multiplier.
 *   4. Routing    - split easy requests onto a smaller model, priced on the
 *                   post-caching, post-batch cost.
 *   5. Committed  - Meterline's flat 20% discount on whatever is left, last,
 *                   because it is a discount on the final committed spend and
 *                   changes no token maths.
 */

import {
  MODELS,
  QUALITY_TIER,
  TASK_FLOOR,
  type Model,
  type QualityRequirement,
  type TaskType,
  type Tier,
  getModel,
} from "./pricing";

export interface WorkloadLine {
  id: string;
  label: string;
  /** Optional team or project this line belongs to. Drives the by-owner rollup. */
  owner?: string;
  modelId: string;
  requestsPerMonth: number;
  inputTokens: number;
  outputTokens: number;
  taskType: TaskType;
  quality: QualityRequirement;
  cacheableShare: number;
  batchShare: number;
}

export interface LeverBreakdown {
  downgrade: number;
  caching: number;
  batch: number;
  routing: number;
  committed: number;
}

export interface ModelOption {
  model: Model;
  tier: Tier;
  monthlyCost: number;
  isCurrent: boolean;
  tradeoff: string;
}

export interface LineResult {
  line: WorkloadLine;
  currentModel: Model;
  recommendedModel: Model;
  routedModel: Model | null;
  routingShare: number;
  requiredTier: Tier;
  baselineMonthly: number;
  optimisedMonthly: number;
  monthlySavings: number;
  annualSavings: number;
  levers: LeverBreakdown;
  options: ModelOption[];
  notes: string[];
}

export interface Report {
  lines: LineResult[];
  baselineMonthly: number;
  optimisedMonthly: number;
  monthlySavings: number;
  annualSavings: number;
  levers: LeverBreakdown;
  verdict: "already-efficient" | "savings" | "high-savings";
}

/** Assumed prompt-cache lifetime used for the write/hit model. */
export const CACHE_TTL_MINUTES = 5;
export const MINUTES_PER_MONTH = 30 * 24 * 60;
/** Assumed share of requests a router can send to a smaller model. */
export const ROUTING_EASY_SHARE = 0.4;
/** Meterline committed-capacity discount, applied flat on list price. */
export const COMMITTED_CAPACITY_DISCOUNT = 0.2;
export const ALREADY_EFFICIENT_BELOW = 50;
export const METERLINE_CTA_ABOVE = 1000;

const ROUTABLE_TASKS: TaskType[] = ["chat", "rag", "classification", "summarisation"];

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

export function requiredTierFor(taskType: TaskType, quality: QualityRequirement): Tier {
  return Math.max(QUALITY_TIER[quality], TASK_FLOOR[taskType]) as Tier;
}

interface CostOptions {
  caching: boolean;
  batchShare: number;
}

/**
 * Monthly cost of running `line` on `model`.
 *
 * Caching model: the repeated prefix is written once per cache window (one
 * write per 5 minutes of traffic, capped at one per request when traffic is
 * sparse) and read back on every later request in that window. Workloads below
 * ~8,640 requests/month never keep a 5-minute cache warm, so caching saves them
 * nothing, which is the honest answer.
 */
export function monthlyCost(model: Model, line: WorkloadLine, opts: CostOptions): number {
  const p = model.pricing;
  const requests = Math.max(0, line.requestsPerMonth);
  const caching = opts.caching && line.cacheableShare > 0 && p.cacheRead !== null;
  const cachedTokens = caching ? line.inputTokens * clamp01(line.cacheableShare) : 0;
  const freshInputTokens = line.inputTokens - cachedTokens;

  const windows = Math.min(requests, MINUTES_PER_MONTH / CACHE_TTL_MINUTES);
  const hits = Math.max(0, requests - windows);
  const misses = requests - hits;

  const freshCost =
    (requests * freshInputTokens * p.input + requests * line.outputTokens * p.output) / 1_000_000;
  const cachedReadCost = caching
    ? (hits * cachedTokens * (p.cacheRead as number) + misses * cachedTokens * p.input) / 1_000_000
    : (requests * cachedTokens * p.input) / 1_000_000;
  const cacheWriteCost = caching
    ? (windows * cachedTokens * (p.cacheWrite ?? 0)) / 1_000_000
    : 0;

  const interactive = freshCost + cachedReadCost;
  const batchShare = p.batchMultiplier !== null ? clamp01(opts.batchShare) : 0;
  const batchFactor = 1 - batchShare + batchShare * (p.batchMultiplier ?? 1);

  return interactive * batchFactor + cacheWriteCost;
}

function cheaperFirst(a: { monthlyCost: number }, b: { monthlyCost: number }): number {
  return a.monthlyCost - b.monthlyCost;
}

function optimisedWithoutRouting(model: Model, line: WorkloadLine): number {
  return monthlyCost(model, line, { caching: true, batchShare: line.batchShare });
}

function tradeoffFor(model: Model, current: Model, line: WorkloadLine, monthlyCostValue: number): string {
  const tier = model.tiers[line.taskType];
  const currentTier = current.tiers[line.taskType];
  if (model.id === current.id) return "Your current setup, kept as the reference point.";
  if (tier > currentTier) return "Higher capability tier than you run today, for the extra spend.";
  if (tier === currentTier) {
    return monthlyCostValue < 0 ? "Same quality tier, cheaper." : "Same quality tier at a similar price.";
  }
  return "One tier lower for this task type, which is why the price moves.";
}

export function computeLine(line: WorkloadLine): LineResult {
  const current = getModel(line.modelId);
  if (!current) throw new Error(`Unknown model: ${line.modelId}`);

  const requiredTier = requiredTierFor(line.taskType, line.quality);
  const notes: string[] = [];

  const baseline = monthlyCost(current, line, { caching: false, batchShare: 0 });

  const qualifying = MODELS.filter((m) => m.tiers[line.taskType] >= requiredTier).map((m) => ({
    model: m,
    monthlyCost: monthlyCost(m, line, { caching: false, batchShare: 0 }),
    optimisedCost: optimisedWithoutRouting(m, line),
  }));
  qualifying.sort(cheaperFirst);

  // Pick the model that is cheapest once caching and batch are applied, but only
  // if its list-price cost already beats what you pay today. That keeps the
  // downgrade lever non-negative while still letting a cache-friendly model win.
  const viable = qualifying.filter((q) => q.monthlyCost < baseline);
  const best = (viable.length ? viable : qualifying)
    .slice()
    .sort((a, b) => a.optimisedCost - b.optimisedCost)[0];
  const recommended = best && best.monthlyCost < baseline ? best.model : current;
  if (best && best.monthlyCost < baseline) {
    notes.push(
      `Cheapest model that clears your quality bar for ${line.taskType}: ${recommended.name}.`,
    );
  } else {
    notes.push("Your current model is already the cheapest that clears your quality bar.");
  }

  const afterDowngrade = monthlyCost(recommended, line, { caching: false, batchShare: 0 });
  const afterCache = monthlyCost(recommended, line, { caching: true, batchShare: 0 });
  const afterBatch = monthlyCost(recommended, line, { caching: true, batchShare: line.batchShare });

  if (line.cacheableShare > 0 && recommended.pricing.cacheRead === null) {
    notes.push(
      `${recommended.name} publishes no cache read price, so caching is left out rather than guessed.`,
    );
  } else if (line.cacheableShare > 0 && afterDowngrade - afterCache < 0.01) {
    notes.push(
      "Too few requests to keep a 5-minute prompt cache warm, so caching saves nothing here.",
    );
  }
  if (line.batchShare > 0 && recommended.pricing.batchMultiplier === null) {
    notes.push(
      `${recommended.name} has no published batch rate, so batch pricing is left out for this line.`,
    );
  }

  let routedModel: Model | null = null;
  let routingShare = 0;
  let afterRouting = afterBatch;
  if (ROUTABLE_TASKS.includes(line.taskType) && line.quality !== "frontier") {
    const floorTier = TASK_FLOOR[line.taskType];
    const smallCandidates = MODELS.filter((m) => m.tiers[line.taskType] >= floorTier)
      .map((m) => ({ model: m, monthlyCost: optimisedWithoutRouting(m, line) }))
      .sort(cheaperFirst);
    const small = smallCandidates[0];
    if (small && small.model.id !== recommended.id && small.monthlyCost < afterBatch) {
      routedModel = small.model;
      routingShare = ROUTING_EASY_SHARE;
      afterRouting = routingShare * small.monthlyCost + (1 - routingShare) * afterBatch;
    }
  } else if (line.quality === "frontier" && ROUTABLE_TASKS.includes(line.taskType)) {
    notes.push("Routing skipped: you asked for frontier quality on every request.");
  }

  const afterCommitted = afterRouting * (1 - COMMITTED_CAPACITY_DISCOUNT);

  const levers: LeverBreakdown = {
    downgrade: baseline - afterDowngrade,
    caching: afterDowngrade - afterCache,
    batch: afterCache - afterBatch,
    routing: afterBatch - afterRouting,
    committed: afterRouting - afterCommitted,
  };

  const options: ModelOption[] = qualifying
    .slice()
    .sort((a, b) => a.optimisedCost - b.optimisedCost)
    .slice(0, 3)
    .map((q) => ({
      model: q.model,
      tier: q.model.tiers[line.taskType],
      monthlyCost: q.optimisedCost,
      isCurrent: q.model.id === current.id,
      tradeoff: tradeoffFor(q.model, current, line, q.optimisedCost - baseline),
    }));
  if (!options.some((o) => o.isCurrent)) {
    options.push({
      model: current,
      tier: current.tiers[line.taskType],
      monthlyCost: optimisedWithoutRouting(current, line),
      isCurrent: true,
      tradeoff: tradeoffFor(current, current, line, 0),
    });
  }

  const optimised = afterCommitted;
  return {
    line,
    currentModel: current,
    recommendedModel: recommended,
    routedModel,
    routingShare,
    requiredTier,
    baselineMonthly: baseline,
    optimisedMonthly: optimised,
    monthlySavings: baseline - optimised,
    annualSavings: (baseline - optimised) * 12,
    levers,
    options,
    notes,
  };
}

export function computeReport(lines: WorkloadLine[]): Report {
  const results = lines.map(computeLine);
  const baselineMonthly = results.reduce((s, r) => s + r.baselineMonthly, 0);
  const optimisedMonthly = results.reduce((s, r) => s + r.optimisedMonthly, 0);
  const levers = results.reduce<LeverBreakdown>(
    (acc, r) => ({
      downgrade: acc.downgrade + r.levers.downgrade,
      caching: acc.caching + r.levers.caching,
      batch: acc.batch + r.levers.batch,
      routing: acc.routing + r.levers.routing,
      committed: acc.committed + r.levers.committed,
    }),
    { downgrade: 0, caching: 0, batch: 0, routing: 0, committed: 0 },
  );
  const monthlySavings = baselineMonthly - optimisedMonthly;
  const verdict =
    monthlySavings < ALREADY_EFFICIENT_BELOW
      ? "already-efficient"
      : monthlySavings >= METERLINE_CTA_ABOVE
        ? "high-savings"
        : "savings";
  return {
    lines: results,
    baselineMonthly,
    optimisedMonthly,
    monthlySavings,
    annualSavings: monthlySavings * 12,
    levers,
    verdict,
  };
}

export function leverTotal(levers: LeverBreakdown): number {
  return (
    levers.downgrade + levers.caching + levers.batch + levers.routing + levers.committed
  );
}
