import { describe, expect, it } from "vitest";
import {
  COMMITTED_CAPACITY_DISCOUNT,
  ROUTING_EASY_SHARE,
  computeLine,
  computeReport,
  monthlyCost,
  requiredTierFor,
  type WorkloadLine,
} from "../lib/engine";
import { getModel, type TaskType } from "../lib/pricing";

function line(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "line-1",
    label: "Support chat",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 100_000,
    inputTokens: 1_000,
    outputTokens: 500,
    taskType: "chat",
    quality: "frontier",
    cacheableShare: 0,
    batchShare: 0,
    ...overrides,
  };
}

describe("baseline cost", () => {
  it("prices a workload from published per-token rates", () => {
    // 100k requests x (1,000 input @ $8/M + 500 output @ $40/M)
    const result = computeLine(line({ modelId: "gpt-6.3-astra" }));
    expect(result.baselineMonthly).toBeCloseTo(2800, 6);
    // Nothing else can move: no cacheable prefix, no batch share, no routing
    // (frontier), so the only remaining lever is the committed-capacity one.
    const sum = result.levers.caching + result.levers.batch + result.levers.routing;
    expect(sum).toBeCloseTo(0, 6);
    // committed = 20% of the pre-discount total, i.e. 25% of what is left
    expect(result.levers.committed).toBeCloseTo(result.optimisedMonthly * 0.25, 6);
  });

  it("still finds a cheaper model inside the frontier tier", () => {
    // "Must stay frontier" rules out a tier drop, not a cheaper frontier model.
    const result = computeLine(line({ modelId: "gpt-6.3-astra" }));
    expect(result.requiredTier).toBe(3);
    expect(result.recommendedModel.tiers.chat).toBe(3);
    expect(result.recommendedModel.id).toBe("mistral-large-4");
    expect(result.levers.downgrade).toBeGreaterThan(0);
  });

  it("reports annual savings as twelve times the monthly figure", () => {
    const result = computeLine(line({ requestsPerMonth: 200_000 }));
    expect(result.annualSavings).toBeCloseTo(result.monthlySavings * 12, 6);
  });
});

describe("quality tiers", () => {
  it("keeps frontier-tier models for 'must stay frontier'", () => {
    const result = computeLine(
      line({ modelId: "gpt-6.2-sol", taskType: "classification", quality: "frontier" }),
    );
    expect(result.requiredTier).toBe(3);
    expect(result.recommendedModel.tiers.classification).toBe(3);
    expect(result.levers.downgrade).toBeGreaterThan(0);
  });

  it("never recommends a more expensive model than the one in use", () => {
    // A tiny Luna workload is already cheaper than every frontier-tier option,
    // so the engine leaves it alone even though the user asked for frontier.
    const result = computeLine(
      line({ modelId: "gpt-6-luna", taskType: "classification", quality: "frontier" }),
    );
    expect(result.recommendedModel.id).toBe("gpt-6-luna");
    expect(result.optimisedMonthly).toBeLessThanOrEqual(result.baselineMonthly);
  });

  it("never recommends below the task floor even for 'cheapest that works'", () => {
    expect(requiredTierFor("code", "cheapest")).toBe(2);
    expect(requiredTierFor("agentic", "cheapest")).toBe(2);
    const result = computeLine(
      line({ modelId: "claude-fable-5.2", taskType: "code", quality: "cheapest" }),
    );
    expect(result.recommendedModel.tiers.code).toBeGreaterThanOrEqual(2);
  });

  it("does not downgrade when the current model already wins", () => {
    const result = computeLine(
      line({ modelId: "ministral-3-8b", taskType: "classification", quality: "cheapest" }),
    );
    expect(result.recommendedModel.id).toBe("ministral-3-8b");
    expect(result.levers.downgrade).toBeCloseTo(0, 6);
  });
});

describe("levers do not double count", () => {
  const tasks: TaskType[] = ["chat", "classification", "summarisation", "code", "rag", "agentic"];

  it("always splits the total saving exactly across the levers", () => {
    for (const taskType of tasks) {
      for (const quality of ["frontier", "good_enough", "cheapest"] as const) {
        for (const cacheableShare of [0, 0.35, 0.8]) {
          for (const batchShare of [0, 0.4, 1]) {
            const l = line({
              taskType,
              quality,
              cacheableShare,
              batchShare,
              requestsPerMonth: 60_000,
              inputTokens: 2_500,
              outputTokens: 400,
            });
            const r = computeLine(l);
            const sum =
              r.levers.downgrade +
              r.levers.caching +
              r.levers.batch +
              r.levers.routing +
              r.levers.committed;
            expect(sum).toBeCloseTo(r.baselineMonthly - r.optimisedMonthly, 6);
            for (const value of Object.values(r.levers)) {
              expect(value).toBeGreaterThanOrEqual(-1e-9);
            }
            expect(r.optimisedMonthly).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });

  it("prices caching on the model it recommends, not the model it replaces", () => {
    const l = line({
      modelId: "gpt-6.3-astra",
      taskType: "chat",
      quality: "cheapest",
      cacheableShare: 0.5,
      requestsPerMonth: 50_000,
    });
    const result = computeLine(l);
    const recommended = result.recommendedModel;
    expect(recommended.id).not.toBe("gpt-6.3-astra");

    // Caching is measured on the recommended model's own cache prices.
    const onRecommended =
      monthlyCost(recommended, l, { caching: false, batchShare: 0 }) -
      monthlyCost(recommended, l, { caching: true, batchShare: 0 });
    expect(result.levers.caching).toBeCloseTo(onRecommended, 6);

    // The naive "cache the old model too" number is bigger. That is the double
    // count this engine refuses to make.
    const current = getModel("gpt-6.3-astra")!;
    const onCurrentModel =
      monthlyCost(current, l, { caching: false, batchShare: 0 }) -
      monthlyCost(current, l, { caching: true, batchShare: 0 });
    expect(onCurrentModel).toBeGreaterThan(result.levers.caching);
    expect(
      result.levers.downgrade + result.levers.caching,
    ).toBeLessThan(result.levers.downgrade + onCurrentModel);
  });

  it("does not count a routing saving when the recommendation is already the small model", () => {
    const result = computeLine(
      line({ modelId: "ministral-3-8b", taskType: "chat", quality: "cheapest" }),
    );
    expect(result.routedModel).toBeNull();
    expect(result.levers.routing).toBeCloseTo(0, 6);
  });
});

describe("individual levers", () => {
  it("saves nothing on caching when traffic is too sparse to keep a 5-minute cache warm", () => {
    const sparse = line({
      modelId: "mistral-large-4",
      requestsPerMonth: 1_000,
      cacheableShare: 0.8,
    });
    const model = getModel("mistral-large-4")!;
    expect(monthlyCost(model, sparse, { caching: true, batchShare: 0 })).toBeCloseTo(
      monthlyCost(model, sparse, { caching: false, batchShare: 0 }),
      6,
    );

    // ~1 request every 43 minutes: the cache is always cold, so the honest
    // answer is zero, and the line says why.
    const result = computeLine({ ...sparse, modelId: "gpt-6.3-astra", quality: "frontier" });
    expect(result.levers.caching).toBeCloseTo(0, 6);
    expect(result.notes.join(" ")).toMatch(/5-minute prompt cache/);
  });

  it("applies the batch discount only to the share that can wait", () => {
    const l = line({
      modelId: "gpt-6.3-astra",
      quality: "frontier",
      batchShare: 0.5,
    });
    const result = computeLine(l);
    const interactive = monthlyCost(result.recommendedModel, l, {
      caching: false,
      batchShare: 0,
    });
    // 50% of traffic at 50% off is a 25% saving on the interactive total.
    expect(result.levers.batch).toBeCloseTo(interactive * 0.25, 6);
  });

  it("routes a stated share of easy requests to a smaller model", () => {
    const result = computeLine(
      line({ modelId: "claude-sonnet-5.5", taskType: "chat", quality: "good_enough" }),
    );
    expect(result.routedModel).not.toBeNull();
    expect(result.routingShare).toBe(ROUTING_EASY_SHARE);
    expect(result.levers.routing).toBeGreaterThan(0);
  });

  it("takes the committed-capacity discount off what is left, last", () => {
    const result = computeLine(line({ requestsPerMonth: 300_000 }));
    const beforeDiscount = result.optimisedMonthly / (1 - COMMITTED_CAPACITY_DISCOUNT);
    expect(result.levers.committed).toBeCloseTo(beforeDiscount * COMMITTED_CAPACITY_DISCOUNT, 6);
  });
});

describe("report level", () => {
  it("adds lines up and flags an already-efficient setup", () => {
    const report = computeReport([
      line({
        id: "a",
        modelId: "qwen3.5-9b",
        taskType: "classification",
        quality: "cheapest",
        requestsPerMonth: 5_000,
        inputTokens: 300,
        outputTokens: 20,
        cacheableShare: 0,
        batchShare: 0,
      }),
    ]);
    expect(report.verdict).toBe("already-efficient");
    expect(report.monthlySavings).toBeLessThan(50);
  });

  it("flags a high-savings report for the Meterline call to action", () => {
    const report = computeReport([line({ requestsPerMonth: 500_000 })]);
    expect(report.verdict).toBe("high-savings");
    expect(report.monthlySavings).toBeGreaterThan(1000);
    expect(report.annualSavings).toBeCloseTo(report.monthlySavings * 12, 6);
  });
});
