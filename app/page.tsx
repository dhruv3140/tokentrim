import WorkloadForm from "@/components/WorkloadForm";
import { PRICING_CHECKED_ON, PROVIDER_LABELS, MODELS } from "@/lib/pricing";

const SOURCES: Array<{ provider: keyof typeof PROVIDER_LABELS; url: string; label: string }> = [
  { provider: "openai", url: "https://platform.openai.com/docs/pricing", label: "OpenAI API pricing" },
  { provider: "anthropic", url: "https://platform.claude.com/docs/en/about-claude/pricing", label: "Anthropic model pricing" },
  { provider: "google", url: "https://ai.google.dev/gemini-api/docs/pricing", label: "Gemini Developer API pricing" },
  { provider: "mistral", url: "https://docs.mistral.ai/inference/pricing", label: "Mistral inference pricing" },
  { provider: "deepseek", url: "https://api-docs.deepseek.com/quick_start/pricing", label: "DeepSeek models and pricing" },
  { provider: "together", url: "https://www.together.ai/pricing", label: "Together AI pricing" },
];

const FAQ = [
  {
    q: "Is my data stored?",
    a: "The workload you type is saved so your report link keeps working, and nothing else is. Your email is stored separately only if you hand it over after seeing the numbers, and it never appears on the public report page.",
  },
  {
    q: "How accurate is this?",
    a: "The arithmetic is exact and every price is a published list rate, but your token counts are estimates. Each lever runs on a stated assumption: a 5-minute prompt cache, 40% of traffic routable, 20% committed-capacity discount. If your real volumes are half of what you entered, your savings are roughly half too.",
  },
  {
    q: "Which prices are you using?",
    a: `Official list prices from each provider's own pricing page, checked ${PRICING_CHECKED_ON}. Where a provider publishes no cache read price or no batch rate, that lever is switched off rather than guessed.`,
  },
  {
    q: "Why is a cheaper model sometimes not recommended?",
    a: "Because your quality requirement rules it out. Pick \"must stay frontier\" and we only compare frontier-tier models; pick \"cheapest that works\" and we compare everything that clears the task's floor, which is higher for code and agentic work than for classification.",
  },
  {
    q: "Do I need an account or an API key?",
    a: "No. No login, no key, no credit card. The plain-English intake uses an LLM only if this deployment has a key configured; otherwise a rule-based parser fills the same form, and it costs nothing.",
  },
];

export default function Home() {
  return (
    <div className="space-y-14 pb-10">
      <section className="pt-6 sm:pt-10">
        <p className="chip inline-block">Free · no login · real published prices</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Cut your LLM bill without cutting quality.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-[var(--ink-dim)]">
          Describe your workload and see which cheaper models, caching, batch pricing and routing would
          do the same job. Every number traces to the provider&apos;s own price list.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a className="btn btn-primary" href="#audit">
            Audit my LLM spend
          </a>
          <a className="btn" href="#how-it-works">
            How the maths works
          </a>
        </div>
      </section>

      <section id="audit" aria-labelledby="audit-heading">
        <h2 id="audit-heading" className="text-2xl font-semibold tracking-tight">
          Your workload
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-dim)]">
          {MODELS.length} current models across {Object.keys(PROVIDER_LABELS).length} providers. Form state
          survives a page reload.
        </p>
        <div className="mt-5">
          <WorkloadForm />
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="how-heading" className="space-y-4">
        <h2 id="how-heading" className="text-2xl font-semibold tracking-tight">
          How the maths works
        </h2>
        <p className="max-w-3xl text-[var(--ink-dim)]">
          Five levers, applied in a fixed order. Each one is measured after the one before it, so the
          savings you see never include the same dollar twice.
        </p>
        <ol className="grid gap-3 sm:grid-cols-2">
          {[
            ["Downgrade", "Find the cheapest model that clears your quality bar for that task type. Applied first because it resets the price basis for everything after it."],
            ["Prompt caching", "Price the repeated prefix at the model's own cache read rate, with a write cost per cache window. Sparse traffic gets no credit: a 5-minute cache goes cold."],
            ["Batch pricing", "Apply the model's published batch rate to the share of traffic that can wait 24 hours."],
            ["Routing", "Send an assumed 40% of easy requests to the smallest model that clears the task floor. Conservative next to RouteLLM's published result of 95% of GPT-4 quality with 26% of calls going to GPT-4."],
            ["Committed capacity", "Meterline buys committed capacity at a discount, so we take a flat 20% off whatever is left and say so."],
          ].map(([title, body]) => (
            <li key={title} className="card p-4">
              <h3 className="text-sm font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-[var(--ink-dim)]">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="pricing-sources" aria-labelledby="sources-heading" className="space-y-3">
        <h2 id="sources-heading" className="text-2xl font-semibold tracking-tight">
          Where the prices come from
        </h2>
        <p className="text-sm text-[var(--ink-dim)]">
          Checked {PRICING_CHECKED_ON}. Full per-model table with cache and batch rates in the repo&apos;s
          PRICING_SOURCES.md.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {SOURCES.map((source) => (
            <li key={source.provider} className="card flex items-center justify-between gap-3 p-3 text-sm">
              <span>{PROVIDER_LABELS[source.provider]}</span>
              <a className="underline text-[var(--ink-dim)]" href={source.url} rel="noreferrer noopener" target="_blank">
                {source.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq-heading" className="space-y-3">
        <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight">
          Questions
        </h2>
        <div className="space-y-2">
          {FAQ.map((item) => (
            <details key={item.q} className="card p-4">
              <summary className="cursor-pointer text-sm font-semibold">{item.q}</summary>
              <p className="mt-2 text-sm text-[var(--ink-dim)]">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
