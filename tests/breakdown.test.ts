import { describe, expect, it } from "vitest";
import { computeReport, type WorkloadLine } from "../lib/engine";
import { percentShares, rollupByModel, rollupByOwner, unitCosts } from "../lib/breakdown";

function line(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "line-1",
    label: "Support bot",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 100_000,
    inputTokens: 2_000,
    outputTokens: 400,
    taskType: "chat",
    quality: "frontier",
    cacheableShare: 0.5,
    batchShare: 0,
    ...overrides,
  };
}

describe("rollupByModel", () => {
  it("groups spend by current model and the shares add to 1", () => {
    const report = computeReport([
      line({ id: "a", modelId: "gpt-6.3-astra" }),
      line({ id: "b", modelId: "gpt-6.3-astra", requestsPerMonth: 50_000 }),
      line({ id: "c", modelId: "claude-fable-5.2", requestsPerMonth: 10_000 }),
    ]);
    const slices = rollupByModel(report);
    expect(slices).toHaveLength(2);
    expect(slices[0].key).toBe("gpt-6.3-astra");
    expect(slices[0].lines).toBe(2);
    expect(slices.reduce((sum, slice) => sum + slice.share, 0)).toBeCloseTo(1, 6);
    // Largest spender first.
    expect(slices[0].monthlyCost).toBeGreaterThanOrEqual(slices[1].monthlyCost);
  });

  it("sums to the baseline total", () => {
    const report = computeReport([line({ id: "a" }), line({ id: "b", modelId: "gpt-6-luna" })]);
    const total = rollupByModel(report).reduce((sum, slice) => sum + slice.monthlyCost, 0);
    expect(total).toBeCloseTo(report.baselineMonthly, 6);
  });
});

describe("rollupByOwner", () => {
  it("skips lines with no owner and shares only the labelled spend", () => {
    const report = computeReport([
      line({ id: "a", owner: "Support" }),
      line({ id: "b", owner: "Support", requestsPerMonth: 40_000 }),
      line({ id: "c", owner: "Search", requestsPerMonth: 10_000 }),
      line({ id: "d" }),
    ]);
    const slices = rollupByOwner(report);
    expect(slices.map((slice) => slice.key)).toEqual(["Support", "Search"]);
    expect(slices[0].lines).toBe(2);
    expect(slices.reduce((sum, slice) => sum + slice.share, 0)).toBeCloseTo(1, 6);
    const labelled = report.lines
      .filter((entry) => entry.line.owner)
      .reduce((sum, entry) => sum + entry.baselineMonthly, 0);
    expect(slices.reduce((sum, slice) => sum + slice.monthlyCost, 0)).toBeCloseTo(labelled, 6);
  });

  it("returns nothing when no line has an owner", () => {
    expect(rollupByOwner(computeReport([line()]))).toEqual([]);
  });
});

describe("unitCosts", () => {
  it("computes cost per thousand requests from the baseline", () => {
    const report = computeReport([line({ requestsPerMonth: 200_000 })]);
    const unit = unitCosts(report);
    expect(unit.requestsPerMonth).toBe(200_000);
    expect(unit.costPerThousandRequests).toBeCloseTo((report.baselineMonthly / 200_000) * 1000, 6);
  });

  it("returns null cost per customer when the count is missing, not zero", () => {
    const report = computeReport([line()]);
    expect(unitCosts(report).costPerCustomer).toBeNull();
    expect(unitCosts(report, 0).costPerCustomer).toBeNull();
    expect(unitCosts(report, 500).costPerCustomer).toBeCloseTo(report.baselineMonthly / 500, 6);
  });
});

describe("percentShares", () => {
  it("adds to exactly 100 instead of 101", () => {
    const slices = [0.375, 0.25, 0.2, 0.18].map((share, index) => ({
      key: `k${index}`,
      label: `k${index}`,
      monthlyCost: share * 100,
      share,
      lines: 1,
    }));
    const shares = percentShares(slices);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    expect(shares.every((value) => Number.isInteger(value))).toBe(true);
  });

  it("gives the extra point to the largest remainder", () => {
    const slices = [0.34, 0.33, 0.33].map((share, index) => ({
      key: `k${index}`,
      label: `k${index}`,
      monthlyCost: share,
      share,
      lines: 1,
    }));
    expect(percentShares(slices).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("returns nothing for no slices", () => {
    expect(percentShares([])).toEqual([]);
  });
});
