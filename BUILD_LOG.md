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
$5/day LLM cap. 31 tests, CI green on the first two commits, repo public.
**Learned:** Two things about prices that changed the product. First, several providers publish no batch
rate or no cache read price, so "savings" from those levers would have been invented; the engine now
switches a lever off and says so. Second, caching only pays above roughly 8,600 requests a month, because
a 5-minute cache goes cold between requests below that; the report says that too, instead of crediting a
saving the user will never see.
**Stuck on:** The Vercel build failed on the first deployment and the production domain serves
DEPLOYMENT_NOT_FOUND, while a clean clone builds locally and CI passes on the same commit. Next step is
reading the build log. The Neon project exists but I have not captured its connection string yet.
**Tomorrow:** Deploy green with the database wired up, then Lighthouse on the deployed URL, then the
entrepreneurial docs.
