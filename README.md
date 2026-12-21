# TokenTrim

TokenTrim is a free LLM cost audit: describe a workload in plain English and it prices your current setup
against cheaper models, prompt caching, batch pricing, routing and committed capacity, with every price
taken from the provider's own pricing page. It is built for the Meterline assignment (an LLM cost
optimizer that doubles as a lead-generation tool for committed API capacity).

**Live:** https://tokentrim-two-eta.vercel.app/
**Repo:** https://github.com/dhruv3140/tokentrim

![Home page](docs/home.png)
![Report page](docs/report.png)
![Report with spend by model, spend by team and cost per customer](docs/report-rollups.png)
![Report on a phone](docs/report-mobile.png)

**Demo video:** [docs/demo.mp4](docs/demo.mp4) — a 12-second capture of the real flow on the deployed site:
load the example workload, press "Show my savings", land on the report, scroll through the lever chart and
the lead form.

**Usage import:** "Import a usage CSV" on the home page reads an export you already have. It needs a model
column, a requests column, and token columns: either per-request `input_tokens` and `output_tokens`, or
monthly `total_input_tokens` and `total_output_tokens`, which are divided by each row's request count. When a
file carries both shapes the per-request columns win. A `team` or `project` column becomes the team rollup. Try `public/usage-sample.csv`. A file with no token columns is refused with a
message naming the columns it needs, and a model with no published price is skipped by name rather than
matched to something close.

Lighthouse mobile on the deployed URL (Chrome, simulated mobile throttling): home **98 / 100 / 96**, report
page **98 / 93 / 96** for performance, accessibility and best practices. The report-page numbers were measured
before the spend-by-model, spend-by-team and cost-per-customer sections were added on 17 Dec; the home page is
unchanged since the measurement.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 37 tests
npm run build      # production build
npm start
```

Deploy: push to `main` on a Vercel project with the repo connected, or `vercel --prod`.

### Environment variables

None are required. The app runs with an empty environment: reports are carried in their URL, the intake
uses the rule-based parser, and leads are accepted without email delivery.

| Variable | What it does | Without it |
| --- | --- | --- |
| `DATABASE_URL` | Postgres (Neon) for reports and leads | Report ids carry the workload in the URL; leads are not stored |
| `NEXT_PUBLIC_SITE_URL` | Base URL used in emails and share links | Falls back to localhost / the request origin |
| `RESEND_API_KEY`, `RESEND_FROM` | Transactional email for the report link | The lead is stored and the UI says the email was not sent |

Email note: the deployed demo uses Resend's free tier with no verified domain, so Resend only delivers to the
account owner's own address. Every other lead is still stored, and the form says the email could not be
sent. Verifying a domain and setting `RESEND_FROM` to an address on it is the only change needed.
| `INTAKE_LLM_API_KEY`, `INTAKE_LLM_PROVIDER`, `INTAKE_LLM_MODEL` | Enables the AI intake (OpenAI-compatible or Gemini) | The rule-based parser runs and the UI says AI intake is off |

## Decisions

1. **Levers run in a fixed order and are measured on the running total.** Downgrade first (it resets the
   price basis), then caching, then batch, then routing, then the 20% committed-capacity discount. A
   property test walks 6 task types x 3 quality levels x 3 cache shares x 3 batch shares and asserts
   `baseline - optimised == sum(levers)` to six decimals. The alternative, computing each lever against
   the original baseline and adding them up, overstates savings by 30-60% on realistic workloads because
   caching and batch both apply to a price that the downgrade already changed.
2. **The recommended model is chosen on optimised cost, not list price.** The cheapest list-price model
   often publishes no cache read rate, so a slightly more expensive model with real cache pricing wins on
   total cost. The downgrade lever is still measured on list price so it can never go negative.
3. **No key, no problem.** The intake ships with a rule-based parser that satisfies the same zod schema as
   the LLM path, so the product works in a deployment with no API key and no spend. The alternative was
   making the required AI feature a hard dependency on a key I do not have.
4. **Missing prices turn a lever off instead of guessing.** DeepSeek and Together publish no batch rate;
   Mistral Small 4 and two Qwen models publish no cache read price. Those levers report zero and say why,
   because a made-up 50% discount would be a made-up dollar figure on a page people screenshot.
5. **Reports are pure functions, so the URL can be the database.** When `DATABASE_URL` is set the id is a
   short random string; when it is not, the workload is encoded in the URL and the report is recomputed on
   read. That keeps every share link working on a deployment with no database, at the cost of a long URL.

More detail in [ARCHITECTURE.md](ARCHITECTURE.md), the price table in
[PRICING_SOURCES.md](PRICING_SOURCES.md), and the tier reasoning in [MODEL_TIERS.md](MODEL_TIERS.md).
