/**
 * Rollups the customer conversations asked for: spend by model, spend by team,
 * and cost per customer. Pure functions over a computed report.
 */
import type { Report } from "./engine";
import { getModel } from "./pricing";

export interface SpendSlice {
  key: string;
  label: string;
  monthlyCost: number;
  share: number;
  lines: number;
}

export function rollupByModel(report: Report): SpendSlice[] {
  const buckets = new Map<string, { monthlyCost: number; lines: number }>();
  for (const line of report.lines) {
    const key = line.currentModel.id;
    const current = buckets.get(key) ?? { monthlyCost: 0, lines: 0 };
    current.monthlyCost += line.baselineMonthly;
    current.lines += 1;
    buckets.set(key, current);
  }
  return toSlices(buckets, report.baselineMonthly, (key) => getModel(key)?.name ?? key);
}

export function rollupByOwner(report: Report): SpendSlice[] {
  const buckets = new Map<string, { monthlyCost: number; lines: number }>();
  for (const line of report.lines) {
    const owner = line.line.owner?.trim();
    if (!owner) continue;
    const current = buckets.get(owner) ?? { monthlyCost: 0, lines: 0 };
    current.monthlyCost += line.baselineMonthly;
    current.lines += 1;
    buckets.set(owner, current);
  }
  const covered = [...buckets.values()].reduce((sum, bucket) => sum + bucket.monthlyCost, 0);
  return toSlices(buckets, covered, (key) => key);
}

function toSlices(
  buckets: Map<string, { monthlyCost: number; lines: number }>,
  total: number,
  label: (key: string) => string,
): SpendSlice[] {
  return [...buckets.entries()]
    .map(([key, value]) => ({
      key,
      label: label(key),
      monthlyCost: value.monthlyCost,
      lines: value.lines,
      share: total > 0 ? value.monthlyCost / total : 0,
    }))
    .sort((a, b) => b.monthlyCost - a.monthlyCost);
}

export interface UnitCosts {
  costPerCustomer: number | null;
  costPerThousandRequests: number | null;
  requestsPerMonth: number;
}

export function unitCosts(report: Report, customersPerMonth?: number): UnitCosts {
  const requestsPerMonth = report.lines.reduce((sum, line) => sum + line.line.requestsPerMonth, 0);
  return {
    costPerCustomer:
      customersPerMonth && customersPerMonth > 0
        ? report.baselineMonthly / customersPerMonth
        : null,
    costPerThousandRequests:
      requestsPerMonth > 0 ? (report.baselineMonthly / requestsPerMonth) * 1000 : null,
    requestsPerMonth,
  };
}

/**
 * Whole-number shares that add to exactly 100, using the largest-remainder
 * method. Rounding each share on its own can print 38 + 25 + 20 + 18 = 101,
 * which reads as a mistake even when every underlying figure is right.
 */
export function percentShares(slices: SpendSlice[]): number[] {
  if (!slices.length) return [];
  const raw = slices.map((slice) => Math.max(0, slice.share) * 100);
  const total = raw.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return slices.map(() => 0);
  const scaled = raw.map((value) => (value / total) * 100);
  const floors = scaled.map(Math.floor);
  let remainder = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = scaled
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floors[order[i].index] += 1;
    remainder -= 1;
  }
  return floors;
}
