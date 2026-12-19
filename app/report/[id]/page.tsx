import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LeverChart from "@/components/LeverChart";
import LeadForm from "@/components/LeadForm";
import CopyLink from "@/components/CopyLink";
import { getStore } from "@/lib/store";
import { decodeWorkload } from "@/lib/report-codec";
import { computeReport } from "@/lib/engine";
import { usd, compact, percent } from "@/lib/format";
import { QUALITY_LABELS, TASK_LABELS } from "@/lib/pricing";
import { percentShares, rollupByModel, rollupByOwner, unitCosts } from "@/lib/breakdown";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function resolveReport(id: string) {
  const stored = await getStore().getReport(id);
  if (stored) return stored;
  const decoded = decodeWorkload(id);
  if (!decoded) return null;
  try {
    return {
      id,
      createdAt: new Date().toISOString(),
      lines: decoded.lines,
      report: computeReport(decoded.lines),
      customersPerMonth: decoded.customersPerMonth,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const stored = await resolveReport(id);
  if (!stored) return { title: "Report not found" };
  const { report } = stored;
  const title =
    report.verdict === "already-efficient"
      ? "Already efficient — no savings found"
      : `${usd(report.monthlySavings)}/month on the table`;
  const description =
    report.verdict === "already-efficient"
      ? "This LLM workload is already close to the cheapest configuration we can find."
      : `From ${usd(report.baselineMonthly)} to ${usd(report.optimisedMonthly)} a month, ${usd(report.annualSavings)} a year. Priced from official provider rates.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ReportPage({ params }: Params) {
  const { id } = await params;
  const stored = await resolveReport(id);
  if (!stored) notFound();

  const { report } = stored;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const reportUrl = `${site}/report/${stored.id}`;
  const savingShare =
    report.baselineMonthly > 0 ? report.monthlySavings / report.baselineMonthly : 0;
  const byModel = rollupByModel(report);
  const byModelShares = percentShares(byModel);
  const byOwner = rollupByOwner(report);
  const byOwnerShares = percentShares(byOwner);
  const unit = unitCosts(report, stored.customersPerMonth);
  const exact = (value: number) =>
    value < 1 ? `$${value.toFixed(3)}` : `$${value.toFixed(2)}`;

  return (
    <article className="space-y-6 pb-10">
      <header className="space-y-3 pt-4">
        <p className="chip inline-block">{stored.id.startsWith("l.") ? "Shared report" : `Report ${stored.id}`}</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {report.verdict === "already-efficient"
            ? "You are already close to the floor."
            : `You could keep ${usd(report.annualSavings)} a year.`}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <CopyLink url={reportUrl} />
          <span className="text-xs text-[var(--ink-dim)]">Public link, no email or company name on it.</span>
        </div>
      </header>

      <section aria-label="Headline numbers" className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="label">You spend now</p>
          <p className="numeric mt-1 text-3xl font-semibold">{usd(report.baselineMonthly)}</p>
          <p className="text-xs text-[var(--ink-dim)]">per month</p>
        </div>
        <div className="card p-4">
          <p className="label">Optimised</p>
          <p className="numeric mt-1 text-3xl font-semibold text-[var(--accent)]">
            {usd(report.optimisedMonthly)}
          </p>
          <p className="text-xs text-[var(--ink-dim)]">
            {percent(savingShare)} less, same quality bar
          </p>
        </div>
        <div className="card p-4">
          <p className="label">Annual saving</p>
          <p className="numeric mt-1 text-3xl font-semibold">{usd(report.annualSavings)}</p>
          <p className="text-xs text-[var(--ink-dim)]">at today&apos;s prices</p>
        </div>
      </section>

      {report.verdict === "high-savings" ? (
        <section className="card border-[var(--accent)] p-4 sm:p-5">
          <h2 className="text-lg font-semibold">This is the workload Meterline sells for</h2>
          <p className="mt-1 text-sm text-[var(--ink-dim)]">
            {usd(report.monthlySavings)} a month is real money at your volume. Meterline buys committed API
            capacity at a discount and routes each request to the cheapest model that can handle it. The
            20% committed-capacity line above is what a discount alone would add; a routing gateway usually
            finds more.
          </p>
          <a className="btn btn-primary mt-3" href="#call">
            Talk to Meterline about this workload
          </a>
        </section>
      ) : null}

      {report.verdict === "already-efficient" ? (
        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-semibold">No invented savings here</h2>
          <p className="mt-1 text-sm text-[var(--ink-dim)]">
            We found less than $50 a month, so there is nothing worth a migration. You are already using a
            model that fits the task, or your volume is too small for caching and batch to pay off. Leave
            your email and we will tell you if that changes for your stack.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="unit-heading" className="card p-4 sm:p-5">
        <h2 id="unit-heading" className="text-lg font-semibold">What each request and each customer costs</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <p className="label">Cost per 1,000 requests</p>
            <p className="numeric mt-1 text-2xl font-semibold">
              {unit.costPerThousandRequests === null ? "n/a" : exact(unit.costPerThousandRequests)}
            </p>
            <p className="text-xs text-[var(--ink-dim)]">
              across {compact(unit.requestsPerMonth)} requests a month
            </p>
          </div>
          <div>
            <p className="label">Cost per active customer</p>
            <p className="numeric mt-1 text-2xl font-semibold">
              {unit.costPerCustomer === null ? "not set" : exact(unit.costPerCustomer)}
            </p>
            <p className="text-xs text-[var(--ink-dim)]">
              {stored.customersPerMonth
                ? `at ${compact(stored.customersPerMonth)} customers a month`
                : "add active customers to see it"}
            </p>
          </div>
          <div>
            <p className="label">After optimisation</p>
            <p className="numeric mt-1 text-2xl font-semibold text-[var(--accent)]">
              {unit.costPerThousandRequests === null
                ? "n/a"
                : exact((report.optimisedMonthly / unit.requestsPerMonth) * 1000)}
            </p>
            <p className="text-xs text-[var(--ink-dim)]">per 1,000 requests, same quality bar</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="model-heading" className="card p-4 sm:p-5">
        <h2 id="model-heading" className="text-lg font-semibold">Where the spend actually goes</h2>
        <p className="mt-1 text-sm text-[var(--ink-dim)]">
          Monthly spend by model, at today&apos;s published prices.
        </p>
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">Monthly spend by model, with each model&apos;s share of the bill</caption>
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-[var(--ink-dim)]">
              <th scope="col" className="py-1 font-medium">Model</th>
              <th scope="col" className="py-1 text-right font-medium">Monthly</th>
              <th scope="col" className="py-1 text-right font-medium">Share</th>
            </tr>
          </thead>
          <tbody>
            {byModel.map((slice, index) => (
              <tr key={slice.key} className="border-t border-[var(--line)]">
                <td className="py-1.5">{slice.label}</td>
                <td className="numeric py-1.5 text-right">{usd(slice.monthlyCost)}</td>
                <td className="numeric py-1.5 text-right">{byModelShares[index]}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        {byOwner.length ? (
          <>
            <h3 className="mt-5 text-sm font-semibold">By team</h3>
            <table className="mt-2 w-full text-sm">
              <caption className="sr-only">
                Monthly spend by team or project, across the lines that carry a team label
              </caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-[var(--ink-dim)]">
                  <th scope="col" className="py-1 font-medium">Team or project</th>
                  <th scope="col" className="py-1 text-right font-medium">Monthly</th>
                  <th scope="col" className="py-1 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {byOwner.map((slice, index) => (
                  <tr key={slice.key} className="border-t border-[var(--line)]">
                    <td className="py-1.5">{slice.label}</td>
                    <td className="numeric py-1.5 text-right">{usd(slice.monthlyCost)}</td>
                    <td className="numeric py-1.5 text-right">{byOwnerShares[index]}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-[var(--ink-dim)]">
              Shares are of the lines that carry a team label.
            </p>
          </>
        ) : null}
      </section>

      <section aria-labelledby="lines-heading" className="space-y-3">
        <h2 id="lines-heading" className="text-2xl font-semibold tracking-tight">
          Line by line
        </h2>
        {report.lines.map((line, index) => (
          <section key={line.line.id} className="card p-4 sm:p-5" aria-label={`Line ${index + 1}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold">
                {index + 1}. {line.line.label}
              </h3>
              <p className="text-xs text-[var(--ink-dim)]">
                {TASK_LABELS[line.line.taskType]} · {QUALITY_LABELS[line.line.quality]} ·{" "}
                {compact(line.line.requestsPerMonth)} requests/mo · {compact(line.line.inputTokens)} in /{" "}
                {compact(line.line.outputTokens)} out tokens
              </p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--line)] p-3">
                <p className="label">Today</p>
                <p className="mt-1 text-sm font-medium">{line.currentModel.name}</p>
                <p className="numeric text-sm text-[var(--ink-dim)]">{usd(line.baselineMonthly)}/mo</p>
              </div>
              <div className="rounded-lg border border-[var(--line)] p-3">
                <p className="label">Recommended</p>
                <p className="mt-1 text-sm font-medium">
                  {line.recommendedModel.id === line.currentModel.id
                    ? "Stay on " + line.currentModel.name
                    : line.recommendedModel.name}
                </p>
                <p className="numeric text-sm text-[var(--ink-dim)]">{usd(line.optimisedMonthly)}/mo</p>
              </div>
              <div className="rounded-lg border border-[var(--line)] p-3">
                <p className="label">Saving</p>
                <p className="numeric mt-1 text-lg font-semibold text-[var(--accent)]">
                  {usd(line.monthlySavings)}/mo
                </p>
                <p className="text-xs text-[var(--ink-dim)]">{usd(line.annualSavings)}/yr</p>
              </div>
            </div>

            <p className="mt-3 text-sm">
              {line.recommendedModel.id === line.currentModel.id
                ? `Keep ${line.currentModel.name}. It already clears the ${line.requiredTier === 3 ? "frontier" : line.requiredTier === 2 ? "mid" : "cheapest"} tier your requirement asks for on this task, and nothing cheaper does.`
                : `${line.recommendedModel.name} clears the same quality bar for ${TASK_LABELS[line.line.taskType].toLowerCase()} at ${usd(line.optimisedMonthly)}/mo once every lever is applied, against ${usd(line.baselineMonthly)}/mo today.`}
            </p>

            <ul className="mt-4 space-y-2 sm:hidden">
              {line.options.map((option) => (
                <li
                  key={option.model.id}
                  className="rounded-lg border border-[var(--line)] p-3"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold">
                      {option.model.name}
                      {option.isCurrent ? " (yours)" : ""}
                    </span>
                    <span className="numeric text-sm font-semibold">{usd(option.monthlyCost)}/mo</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-dim)]">
                    {option.tier === 3 ? "Frontier" : option.tier === 2 ? "Mid" : "Small"} tier.{" "}
                    {option.tradeoff}
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-4 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[36rem] text-sm">
                <caption className="sr-only">
                  Top model options for {line.line.label}, by monthly cost after caching and batch
                </caption>
                <thead>
                  <tr className="text-left text-[var(--ink-dim)]">
                    <th scope="col" className="py-1 pr-3 font-medium">Model</th>
                    <th scope="col" className="py-1 pr-3 font-medium">Tier for this task</th>
                    <th scope="col" className="py-1 pr-3 font-medium">Cost / month</th>
                    <th scope="col" className="py-1 font-medium">Trade-off</th>
                  </tr>
                </thead>
                <tbody>
                  {line.options.map((option) => (
                    <tr key={option.model.id} className="border-t border-[var(--line)]">
                      <th scope="row" className="py-2 pr-3 text-left font-medium">
                        {option.model.name}
                        {option.isCurrent ? " (yours)" : ""}
                      </th>
                      <td className="py-2 pr-3">
                        {option.tier === 3 ? "Frontier" : option.tier === 2 ? "Mid" : "Small"}
                      </td>
                      <td className="numeric py-2 pr-3">{usd(option.monthlyCost)}</td>
                      <td className="py-2 text-[var(--ink-dim)]">{option.tradeoff}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {line.routedModel ? (
              <p className="mt-3 text-sm text-[var(--ink-dim)]">
                Routing sends {percent(line.routingShare)} of this line&apos;s easy requests to{" "}
                {line.routedModel.name} and keeps the rest where it is.
              </p>
            ) : null}

            <ul className="mt-3 space-y-1 text-xs text-[var(--ink-dim)]">
              {line.notes.map((note) => (
                <li key={note}>• {note}</li>
              ))}
            </ul>
          </section>
        ))}
      </section>

      <LeverChart levers={report.levers} />

      <section id="talk" aria-labelledby="talk-heading" className="grid items-start gap-3 sm:grid-cols-2">
        <h2 id="talk-heading" className="sr-only">
          Next steps
        </h2>
        <LeadForm
          reportId={stored.id}
          intent={report.verdict === "already-efficient" ? "price-alerts" : "report"}
          heading={report.verdict === "already-efficient" ? "Tell me when prices drop" : "Save this report"}
          blurb={
            report.verdict === "already-efficient"
              ? "We will email you if a cheaper model or a price cut changes the answer for your stack."
              : "We email you the link and keep this report at the same URL. No newsletter."
          }
          cta={report.verdict === "already-efficient" ? "Notify me" : "Email me the report"}
        />
        {report.verdict === "high-savings" ? (
          <div id="call">
            <LeadForm
              reportId={stored.id}
              intent="call"
              heading="Talk it through with Meterline"
              blurb={`${usd(report.monthlySavings)}/mo is worth a 20-minute call. We will go through your two biggest lines and say what a committed-capacity contract would cover.`}
              cta="Request a call"
            />
          </div>
        ) : null}
      </section>

      <section aria-labelledby="assumptions-heading" className="card p-4 sm:p-5">
        <h2 id="assumptions-heading" className="text-base font-semibold">
          Assumptions behind these numbers
        </h2>
        <ul className="mt-2 space-y-2 text-sm text-[var(--ink-dim)]">
          <li>List prices only, checked 17 December 2026 from official provider pages.</li>
          <li>Prompt cache: one write per 5 minutes of traffic, reads on the rest.</li>
          <li>Routing: 40% of easy requests move to the smallest model that clears the task floor.</li>
          <li>Committed capacity: flat 20% off list, applied last.</li>
          <li>Levers run in order, each measured on what is left, so nothing is counted twice.</li>
        </ul>
      </section>
    </article>
  );
}
