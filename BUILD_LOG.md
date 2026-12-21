# BUILD_LOG

## Day 1 — 2026-12-16
**Hours worked:** 1
**Shipped today:** Nothing running. Read the brief end to end, listed the twelve required root files and
the exact formats, and wrote down the six MVP features as acceptance checks. Picked Next.js 15 with
TypeScript over plain React because one deployment can serve the pages, the API routes and the Open Graph
image, and because the cost engine wants types around a price catalogue.
**Learned:** The first review pass is automated, so file names and formats are pass/fail before anyone
reads the code. Also that the rubric weights entrepreneurial writing 25 points, more than any engineering
dimension, so the docs are not an afterthought.
**Stuck on:** Nothing yet. Two open questions I decided myself rather than asking: what "committed
capacity" means numerically (a flat 20% off list, stated on the page) and how to model prompt caching when
the brief only gives a repeated-prefix share (one cache write per 5 minutes of traffic, reads on the
rest).
**Tomorrow:** Price book from official pages, then the cost engine and its tests.

## Day 2 — 2026-12-17
**Hours worked:** 5 (agent-assisted; see RETRO.md question 4)
**Shipped today:** The price catalogue for 17 models across six providers, read from each provider's own
pricing page today. The deterministic cost engine with five levers in a fixed order and a property test
that proves the levers cannot double count. The plain-English intake with a JSON-schema-constrained prompt,
zod validation, a 12-second timeout and a rule-based fallback that runs with no key at all. The workload
form with localStorage persistence, the results page with the top-three model table and the lever chart,
the public report URL with a generated Open Graph image, and lead capture with per-IP rate limits and a
$5/day LLM cap. 31 tests at the first deploy, CI green on every commit, repo public at github.com/dhruv3140/tokentrim.
Deployed to https://tokentrim-two-eta.vercel.app/ with Postgres for reports and leads, and Resend sending
the report email. Lighthouse mobile: home 98/100/96, report 98/93/96 (performance, accessibility, best
practices).
**Learned:** Two things about prices that changed the product. First, several providers publish no batch
rate or no cache read price, so "savings" from those levers would have been invented; the engine now
switches a lever off and says so. Second, caching only pays above roughly 8,600 requests a month, because
a 5-minute cache goes cold between requests below that; the report says that too, instead of crediting a
saving the user will never see.
**Stuck on:** Two things cost real time. The first deployment failed with "Build cache cleared after a
dependency security block" because next@15.5.4 is flagged for CVE-2025-66478; the build log said so plainly
and upgrading to 15.5.31 fixed it. Then report pages 404'd on the live site because the in-memory store
does not survive between serverless invocations; the Neon integration on Vercel injected DATABASE_URL and
that fixed it. Still open: Resend only delivers to the account owner until a sending domain is verified, so
a public visitor's email is stored but not sent, and the form says so.
**Added the same evening, after the interviews landed:** the product now shows what the three
conversations actually asked for, in this same day's commit. Spend by model, spend by team from an optional
per-line team label, cost per 1,000 requests, and cost per active customer from an optional customer count
(blank means "not set", never a guessed divisor). The alerts request became a numeric budget threshold on
the price-alert form rather than a percentage, because that is what a budget review asks for. 37 tests, 6 of
them new on the rollups.
**Tomorrow:** Start the day-3 commit (accessibility pass on the report page, and the "top three options"
table on mobile), then the day-4 work: a usage-CSV import for the bonus, and tightening the intake prompt
with the failure cases found in testing.

## Day 3 — 2026-12-18
**Hours worked:** 1.5 (agent-assisted; see RETRO.md question 4)
**Shipped today:** Usage-CSV import. A visitor can now upload the export they already have from their
provider instead of retyping numbers into the form: `lib/csv.ts` reads comma, semicolon and tab files,
matches model names (including `openai/gpt-6.3-astra` and versioned snapshots like
`gpt-6.3-astra-2026-01-15`) against the price book, groups rows by model and team, averages the
per-request token counts, and fills the form. A team or project column becomes the team rollup added
yesterday, so an upload lands on a report that already answers the interviews. 12 new tests, 49 in total.
The form's line cap moved from 6 to 8 to fit a real export, and `public/usage-sample.csv` gives a file to
try it with.
**Learned:** The hard part of an import is deciding what not to do. Exports disagree on header names
(`prompt_tokens` against `input_tokens`, `calls` against `requests`) and on whether a token column is per
request or a total. I accepted the synonyms, assumed per request, and said so on the page. Two cases I
refused rather than guessed: a file with no token columns is rejected with a message naming the columns it
needs, because pricing it would mean inventing the biggest input to the calculation, and a model the price
book does not cover is skipped by name rather than matched to something close. When an export holds more
lines than the form does, the page says how many were left out and what share of requests they carry.
**Stuck on:** Nothing blocking. The one thing I could not settle from the data: a provider that reports
only a monthly token total, with no request count, cannot be converted into this model without a guess at
average request size, so those files are rejected too.
**Tomorrow:** The accessibility and mobile pass on the report page (heading order, the two new tables at
320px, focus rings), then the intake prompt tightened against the failure cases in the test file.

## Day 4 — 2026-12-19
**Hours worked:** 1
**Shipped today:** The mobile and accessibility pass on the report page. The top-three model table is
gone below 640px, replaced by stacked cards that keep the model, its monthly cost and the trade-off
together; the four-column table stays for wider screens. The two rollup tables gained captions, the lever
chart's heading moved from h3 to h2 so it no longer skips a level, the forms grid got a labelled section so
its h3s have a parent, and the CSV import control now shows a focus ring when the hidden file input takes
focus. Focus rings, the skip link and text contrast were already in place and were left alone.
**Learned:** The measurement that mattered was not the one I expected. At 320px the page's scrollWidth
equalled the viewport, so the obvious check said the layout was fine, while the table inside its own
scroll container was pushing the cost column off-screen. What found it was listing every element wider than
the viewport and reading the text inside it. A page can fit and still hide the number the reader came for.
Also fixed while checking the tables at 320px: the share column rounded each row on its own and printed
38 + 25 + 20 + 18, which reads as 101%. Shares now use largest-remainder rounding so each table adds to
exactly 100, with three tests.
**Stuck on:** Nothing. The one judgement call: the options table is core content, not a supplemental
dataset, so horizontal scrolling was the wrong answer for it even though the guidance allows that for wide
tables. Stacking costs vertical space and is the right trade here.
**Tomorrow:** Tighten the intake prompt against the failure cases in `tests/intake.test.ts`, then the
embeddable badge or the price-change signup, whichever fits the remaining time before the 21st.

## Day 5 — 2026-12-20
**Hours worked:** 1
**Shipped today:** The intake prompt, rewritten around the failure cases the tests already carried, and the
two code bugs those cases exposed. The prompt now states every unit conversion with its expected answer
(per day x30, per week x4.33, per year /12, and k, M, lakh, crore), gives the per-task token starting points
from the same table the rule-based parser uses, tells the model to split workloads by traffic pattern
rather than by topic, maps older model names onto the current price book explicitly, and says the provider
must match the model id. The rule-based parser learned lakh and crore, which matters for the people this is
written for. And an empty answer from the model is now its own outcome (`no-lines`) instead of a schema
failure, so the user reads "could not find a workload" rather than a validation error. 58 tests, six new,
three of which pin the prompt to the code: every model id appears, every conversion appears, every token
default matches.
**Learned:** The prompt was telling the model to return `{"lines": []}` for a description with no workload,
while the validator rejected an empty array as malformed. So the instruction and the code disagreed, and
the branch written to handle the empty case could never run. A test that reads the prompt back and compares
it with the price book and the token table is what makes that kind of drift visible; prose that describes
code has to be checked against the code.
**Stuck on:** No provider key is configured, so the prompt itself remains unexercised against a real model.
I can prove it is consistent with the code and that the orchestration, validation and fallback paths work
against a stub, and that is all I will claim.
**Tomorrow:** The pre-submission pass: rotate the Resend key, verify the live URL, the video, the root
files and CI, then report ready or missing.

## Day 6 — 2026-12-21
**Hours worked:** 1.5 (agent-assisted; see RETRO.md question 4)
**Shipped today:** The usage import now takes the other shape real exports come in. Until today it required
per-request `input_tokens` and `output_tokens` and refused a file whose token columns were monthly totals;
it now reads `total_input_tokens` and `total_output_tokens`, divides each row by that row's request count,
and says in the notice that it did. When a file carries both shapes the per-request columns win, so a stray
totals column cannot override real counts. Five new tests cover the totals path, a file with a byte order
mark, CRLF endings and thousands separators, a zero-request row that must not be divided by, and the refusal
when neither shape is present. 65 tests, all passing, lint clean, build clean. The day also covered the
submission itself: the Internshala thread was marked with the same repo and live URL that went into the
Google Form on 18 Dec, after checking that the control recorded the existing submission rather than asking
for a new one.
**Learned:** The useful distinction in an import is not the column name but whether the number is per
request or per month, and getting that wrong is a factor of the request count, not a rounding error. The
cheap fix was one division; the test that matters is the file carrying both shapes, because that is the one
where the wrong column could quietly win. Second, smaller thing: CI passes on warnings, and one warning sat
on an unused destructured field in the exact mapping that had just shipped. Fixing it made the mapping
explicit, which is what I should have written the first time.
**Stuck on:** Nothing blocking. Worth recording plainly, because the brief reads commit dates and log
entries side by side: the deliverable went in on 18 Dec, and this sixth day's work happened after that, on
the deadline day. The sequence is visible in the git history either way, and it is better stated here than
glossed.
**Tomorrow:** Nothing scheduled. If this clears Round 1, Round 2 arrives within three working days of
tonight's deadline, and the first thing I would do is re-read the price book against the providers' pages
before trusting any number from it again.
