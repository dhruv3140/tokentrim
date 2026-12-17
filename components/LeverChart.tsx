import { usd } from "@/lib/format";
import type { LeverBreakdown } from "@/lib/engine";

const LEVERS: Array<{ key: keyof LeverBreakdown; label: string; hint: string }> = [
  { key: "downgrade", label: "Model downgrade", hint: "cheapest model that still clears your quality bar" },
  { key: "caching", label: "Prompt caching", hint: "repeated prefix read from cache" },
  { key: "batch", label: "Batch pricing", hint: "traffic that can wait 24 hours" },
  { key: "routing", label: "Routing", hint: "easy requests sent to a small model" },
  { key: "committed", label: "Committed capacity", hint: "Meterline's flat 20% discount" },
];

export default function LeverChart({ levers }: { levers: LeverBreakdown }) {
  const total = LEVERS.reduce((sum, lever) => sum + Math.max(0, levers[lever.key]), 0);
  const max = Math.max(...LEVERS.map((lever) => levers[lever.key]), 0.0001);

  return (
    <div className="card p-4 sm:p-5">
      <h3 className="text-base font-semibold">Where the money comes from</h3>
      <p className="mt-1 text-sm text-[var(--ink-dim)]">
        Each lever is measured after the one above it, so these bars add up to your total saving and
        nothing is counted twice.
      </p>
      <dl className="mt-4 space-y-3">
        {LEVERS.map((lever) => {
          const value = levers[lever.key];
          const width = Math.max(0, Math.min(100, (value / max) * 100));
          return (
            <div key={lever.key}>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-sm font-medium">{lever.label}</dt>
                <dd className="numeric text-sm">{usd(value)}/mo</dd>
              </div>
              <div
                className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--panel-2)]"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${value > 0 ? Math.max(2, width) : 0}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-[var(--ink-dim)]">{lever.hint}</p>
            </div>
          );
        })}
      </dl>
      <p className="mt-4 border-t border-[var(--line)] pt-3 text-sm">
        Total saving <span className="numeric font-semibold">{usd(total)}/mo</span>
      </p>
    </div>
  );
}
