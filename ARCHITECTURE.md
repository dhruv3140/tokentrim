# ARCHITECTURE

## System

```mermaid
flowchart TD
  A[Visitor] -->|plain English| B[/api/intake/]
  B --> C{LLM key configured?}
  C -->|yes, under budget| D[LLM provider\nJSON schema output]
  C -->|no key, over budget,\ntimeout, or invalid| E[Rule-based parser]
  D --> F[zod validation\nlib/intake/schema.ts]
  E --> F
  F -->|rejected| E
  F -->|accepted| G[Workload form\nlocalStorage persistence]
  G -->|POST lines| H[/api/reports/]
  H --> I[Cost engine\nlib/engine.ts]
  I --> J[(Postgres\nreports + leads)]
  H -->|report id| K[/report/id/]
  K --> L[Headline, per-line, top-3 table,\nlever chart]
  K --> M[Open Graph image\nnext/og]
  K -->|email after results| N[/api/leads/]
  N --> J
  N --> O[Resend transactional email]
```

## Data flow from plain English to a report

1. **Intake.** `POST /api/intake` takes up to 1,200 characters. If `INTAKE_LLM_API_KEY` is set and the
   daily budget allows, the text goes to an LLM with a JSON-schema-constrained response format and a
   12-second abort. Whatever comes back is parsed as JSON (fences tolerated) and validated against the
   same zod schema the rule-based parser must satisfy. Any failure, including an unknown model id, falls
   back to `lib/intake/deterministic.ts` and the response says which path ran and why.
2. **Review.** The form shows the lines with an "Inferred: ..." chip per line. Nothing is calculated until
   the user presses the button, so a wrong guess is cheap to fix.
3. **Calculation.** `POST /api/reports` validates the lines with zod, then runs `computeReport`:
   a pure function, no network, no clock, no randomness. The same input always gives the same report.
4. **Storage.** The report is written to Postgres as JSON (id, lines, report, customers_per_month). The
   public page reads it by id. No email is part of the report payload, which is what makes the share URL
   safe to publish.
5. **Rollups.** `lib/breakdown.ts` derives spend by model, spend by team (only from lines that carry a
   team label), cost per 1,000 requests, and cost per active customer. Cost per customer is null when the
   visitor did not give a customer count, so the page shows "not set" instead of a made-up divisor.
6. **Share.** `/report/[id]` renders server-side. `opengraph-image.tsx` renders a 1200x630 PNG from the
   same stored report, so the link preview carries the savings figure.
6. **Lead.** `POST /api/leads` rate-limits per IP, drops honeypot hits, stores the lead, and asks Resend
   for a transactional email. If Resend is not configured the lead is still stored and the UI says the
   email was not sent rather than pretending.

## Why this stack

- **Next.js 15 (App Router) with TypeScript.** Server components render the report page with no client
  JavaScript for the chart or tables, which is what keeps Lighthouse mobile performance high. One
  deployment target serves pages, API routes and the OG image renderer. TypeScript because the engine is
  arithmetic on a typed catalogue: a wrong field name should fail at build time, not in production.
- **No chart library.** The lever chart is a `<dl>` with CSS-width bars and the numbers in text. A chart
  library would add 40-80 kB of client JS to draw five bars.
- **No component library.** Tailwind with a small set of hand-written classes. shadcn/MUI were allowed but
  would have added a dependency tree for one form and one results page.
- **No external fonts.** System font stack: one less render-blocking request, and no layout shift.
- **zod.** One schema is used by the LLM validator, the rule-based parser and the API route, so the three
  cannot drift.
- **Postgres over HTTP (Neon driver).** Serverless-friendly: no connection pool to exhaust on a platform
  that spins functions up and down. The store interface also has an in-memory implementation so local
  development and tests need no database at all.

## How LLM cost and latency are bounded

- **One LLM call per intake, never per calculation.** The cost engine is deterministic code. The model
  cannot change a price, and a report costs zero tokens.
- **Hard input cap** of 1,200 characters, enforced before the request leaves the server.
- **Hard daily spend cap** of $5 (`DAILY_LLM_SPEND_CAP_USD`) tracked in a `llm_spend` table by day, plus a
  300-call daily ceiling. When the cap is hit, `allowLlm` returns false, the request never leaves the
  server, and the rule-based parser answers instead. The user sees a sentence explaining it.
- **12-second timeout** with an AbortController. A slow model costs one aborted request, not a hung page.
- **Per-IP rate limits** on all three routes (20 intakes/hour, 20 reports/hour, 8 leads/hour).
- **Cheapest capable model for the intake** (GPT-6 Luna class at $0.10/$0.50 per million tokens), with
  `max_tokens` capped at 900. At the catalogue's own prices one intake call is about $0.002.
- **Latency:** the intake call is the only network hop and it is capped at 12s; the fallback path is
  synchronous and takes under a millisecond. The report page is a single indexed Postgres read.

## What I would change for 10,000 reports a day

1. **Read path.** Cache the rendered report at the edge (`revalidate` plus a CDN tag keyed by report id).
   Reports are immutable once written, so this is free correctness-wise.
2. **Write path.** Batch inserts or a queue in front of Postgres. 10k inserts/day is trivial for Postgres,
   but the JSONB payload is ~15 kB, so I would move the report body to object storage and keep only the
   headline numbers in the row.
3. **OG images.** They are generated per request today. At scale: generate once on write, store the PNG,
   serve from the CDN.
4. **Rate limiting.** Move from a Postgres counter table to Redis or the platform's edge rate limiter;
   one row update per request does not scale past a few hundred rps.
5. **Intake cost.** Add a cheap classifier in front of the LLM call and only send prose that actually
   needs extraction. Add a per-IP token budget, not just a request budget.
6. **Pricing freshness.** A scheduled job that diffs the provider pricing pages and opens a PR when a
   number moves, so `PRICING_SOURCES.md` and `lib/pricing.ts` cannot silently go stale.
7. **Observability.** Structured logs per report (input hash, model path, intake latency, savings band) so
   the GTM numbers in METRICS.md can actually be computed.
