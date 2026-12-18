# DEVLOG

A running engineering log for the Meterline build (repo name `tokentrim`). It records what was done, in
order, what broke, what fixed it, and what is still open. It is written after the fact from the build
record, so the day boundaries are the real ones.

Commit fact, so nothing here reads as more than it is: the repository has 21 commits and every one of them
is dated 2026-12-17. There is no code committed on any other day.

## Day 1 — 2026-12-16 (planning only, no commits)

One hour, no code. Read the assignment brief end to end, wrote down the twelve required root files and the
exact formats each one has to be in, and turned the six MVP features into acceptance checks I could test
against.

Chose Next.js 15 with TypeScript over a plain React app: one deployment can serve the pages, the API routes
and the Open Graph image, and the cost engine wants types around a price catalogue.

Two questions the brief left open, decided rather than parked: "committed capacity" means a flat 20% off
list price, stated on the page; and prompt caching is modelled as one cache write per five minutes of
traffic with reads on the rest, because the brief gives a repeated-prefix share and not a request pattern.

Nothing was committed, so this day does not appear in the commit history.

## Day 2 — 2026-12-17 (the build; all 21 commits)

Worked in this order.

1. **Price catalogue.** 17 models across six providers, each number read from that provider's own pricing
   page rather than from a comparison article. Written into `PRICING_SOURCES.md` with the source link per
   model, and `MODEL_TIERS.md` for the quality tiers the downgrade lever needs.
2. **Cost engine.** Deterministic, no LLM in the path. Five levers applied in a fixed order: cheaper model
   in the same tier, prompt caching, batch pricing, routing easy requests to a small model, committed
   capacity. A property test proves the levers cannot double count and that they sum to the total.
3. **Intake.** Plain-English description to a structured workload, via a JSON-schema-constrained prompt,
   zod validation on the way back, a 12-second timeout, and a rule-based fallback that runs with no API key
   at all. The fallback validates against the identical schema before it is allowed to return anything.
4. **UI.** Workload form with localStorage persistence, results page with the top-three model table and the
   lever chart, a public report URL with a generated Open Graph image, lead capture with per-IP rate limits
   and a $5/day cap on LLM spend.
5. **Deploy.** Vercel, Postgres for reports and leads, Resend for the report email. CI green on every
   commit. Lighthouse mobile at the first deploy: home 98/100/96 and report 98/93/96 (performance,
   accessibility, best practices).
6. **Rollups added the same evening, after the three customer conversations.** Spend by model, spend by
   team from an optional per-line team label, cost per 1,000 requests, cost per active customer from an
   optional customer count (blank renders "not set", never a guessed divisor). The alert request became a
   dollar threshold on the price-alert form rather than a percentage, because a budget review works in
   dollars. Tests went from 31 to 37, six of them on the rollups.

### What broke, and what fixed it

- **The first deploy failed** with "Build cache cleared after a dependency security block": `next@15.5.4`
  is flagged for CVE-2025-66478. Upgrading to 15.5.31 fixed it. The build log said exactly what was wrong.
- **Report pages 404'd on the live site** after working locally. The in-memory store does not survive
  between serverless invocations. The Neon integration on Vercel injected `DATABASE_URL` and that fixed it.
- **The rule-based parser read a model name as a request count.** The brief's own example, "40k chats a
  month on GPT-4-class models", came back as 4 requests. The parser took the first number with a workload
  noun within sixty characters, and "models" was close enough to `GPT-4`. Fixed by scoring candidates by
  distance to a workload noun so `40k chats` beats `4-class models`, and by skipping any number preceded by
  a hyphen or a dot, which kills version strings like `v3`. Regression test added for the total and the
  nightly-job conversion.
- **Model selection was reversed.** Picking the cheapest list price recommended the model with the worst
  total cost, because the cheapest raw model publishes no cache read price while a model 30% dearer at list
  price wins once caching applies to a repeated prefix. Selection now minimises the *optimised* cost, still
  only among models whose list cost already beats what the user pays today.
- **The intake prompt was trimmed.** Asking the model to estimate token counts with a short rationale made
  the output longer, the estimates no better, and doubled the cost per call. The fields it guessed are now
  marked and the user corrects them in seconds.

### Still open

- **Resend only delivers to the account owner** until a sending domain is verified. A public visitor's
  email is stored but not sent, and the page says so rather than pretending the mail went out.
- **No LLM key is configured in this environment**, so the intake runs on the rule-based fallback by
  default. The LLM path is the intended primary and is only exercised when a key is present.
- **The rule-based parser is heuristic.** It handles the shapes it was tested on; a phrase it has not seen
  will fall back to asking the user to fill the fields.
- **Not built yet:** the accessibility pass on the report page, the "top three options" table on mobile,
  and the usage-CSV import for the bonus.

## Day 3 onward

Nothing committed. The list above is the honest queue, not work in progress.
