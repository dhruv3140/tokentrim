# TESTS

58 automated tests, all run with Vitest. Run everything with `npm test` (or `npx vitest run`).
No network, no database and no API key are needed: the suite runs on pure functions.

```bash
npm test          # all 58
npx vitest run tests/engine.test.ts    # engine only
npx vitest run tests/intake.test.ts    # intake only
npx vitest run tests/breakdown.test.ts # rollups and unit costs only
npx vitest run tests/csv.test.ts       # usage CSV import only
```

CI runs the same suite on every push to main (`.github/workflows/ci.yml`: `npm ci`, lint, type-check,
test, build).

## tests/engine.test.ts — 16 tests on the cost engine

| Test | Covers |
| --- | --- |
| baseline cost › prices a workload from published per-token rates | 100k requests at 1,000 in / 500 out on GPT-6.3 Astra must equal $2,800/month, and no lever may move when there is nothing to cache, batch or route |
| baseline cost › still finds a cheaper model inside the frontier tier | "Must stay frontier" rules out a tier drop, not a cheaper frontier model: Astra must fall to Mistral Large 4 at tier 3 |
| baseline cost › reports annual savings as twelve times the monthly figure | annual = 12 x monthly |
| quality tiers › keeps frontier-tier models for 'must stay frontier' | a frontier requirement never recommends a tier-2 model for classification |
| quality tiers › never recommends a more expensive model than the one in use | a small Luna workload stays on Luna even when the user asks for frontier, because nothing frontier is cheaper |
| quality tiers › never recommends below the task floor even for 'cheapest that works' | code and agentic work floor at tier 2 whatever the user picks |
| quality tiers › does not downgrade when the current model already wins | no phantom "saving" when the model in use is already the cheapest |
| **levers do not double count › always splits the total saving exactly across the levers** | **the no-double-count proof: across 6 task types x 3 quality levels x 3 cache shares x 3 batch shares, baseline minus optimised equals the sum of the five levers to 6 decimal places, and every lever is non-negative** |
| levers do not double count › prices caching on the model it recommends, not the model it replaces | caching saving equals the difference computed at the recommended model's own cache prices, and is strictly smaller than the naive "cache the old model too" number |
| levers do not double count › does not count a routing saving when the recommendation is already the small model | routing contributes exactly zero when there is nothing smaller to route to |
| individual levers › saves nothing on caching when traffic is too sparse to keep a 5-minute cache warm | 1,000 requests/month: caching changes the cost by nothing, and the line says why |
| individual levers › applies the batch discount only to the share that can wait | 50% of traffic at 50% off is exactly a 25% saving on the interactive total, not 50% |
| individual levers › routes a stated share of easy requests to a smaller model | the routed model is cheaper and the share matches the constant |
| individual levers › takes the committed-capacity discount off what is left, last | committed = 20% of the pre-discount total = 25% of the final figure |
| report level › adds lines up and flags an already-efficient setup | multi-line totals and the under-$50 verdict |
| report level › flags a high-savings report for the Meterline call to action | the over-$1,000 verdict and the annual figure |

## tests/intake.test.ts — 15 tests on intake and validation

| Test | Covers |
| --- | --- |
| rule-based intake › splits the brief's example into two lines with the right volumes | "40k chats a month ... nightly job that tags 200k tickets" becomes 40,000/month chat plus 6,000,000/month classification with batch share |
| rule-based intake › always produces payloads that pass the same schema the LLM must pass | the fallback cannot emit anything the validator would reject, across five awkward inputs including empty string |
| rule-based intake › marks guessed fields as inferred | every field the parser guessed is listed on the line |
| validating model output › accepts a well formed payload | the happy path |
| validating model output › accepts JSON wrapped in a markdown fence | models that add ``` fences are still accepted |
| validating model output › rejects prose instead of JSON | "Sure! Here are your lines." is rejected |
| validating model output › rejects a model that is not in the price book | an invented model id cannot reach the engine |
| validating model output › rejects out-of-range shares and missing fields | cacheableShare 1.4, a missing outputTokens, and an empty line array all fail |
| validating model output › corrects a provider that disagrees with the model id | provider is derived from the model, with a warning |
| intake orchestration › uses the model result when it validates | AI path wins when the output is good |
| intake orchestration › falls back to rules when the model returns junk | fallback plus a user-visible notice |
| intake orchestration › falls back to rules when the model times out | a 10ms timeout aborts and falls back |
| intake orchestration › skips the model when the daily budget is spent | the provider is never called when the spend cap is hit |
| intake orchestration › works with no provider configured at all | the no-key deployment path |
| intake orchestration › caps the input length before it reaches the model | 1,700 characters in, 1,200 reach the model |

## What is not covered by automated tests

- The browser flows (form, localStorage persistence, lead form). Verified by hand in the deployed app and
  by screenshot; a Playwright suite is the next step, not something I claimed.
- The Postgres store. It is exercised by hand against the deployed instance; a container-backed
  integration test would need Docker in CI.
- Lighthouse scores. Measured on the deployed URL, not asserted in CI.

## tests/breakdown.test.ts — 9 tests on the rollups the interviews asked for

| Test | Covers |
| --- | --- |
| rollupByModel › groups spend by current model and the shares add to 1 | three lines over two models become two slices, shares sum to 1, biggest spender first |
| rollupByModel › sums to the baseline total | the per-model split adds back to the report's monthly baseline, so no spend goes missing |
| rollupByOwner › skips lines with no owner and shares only the labelled spend | an unlabelled line is not silently attributed; team shares sum to 1 across labelled lines only |
| rollupByOwner › returns nothing when no line has an owner | no empty table on the page |
| unitCosts › computes cost per thousand requests from the baseline | spend per 1,000 requests is derived from the baseline, not invented |
| unitCosts › returns null cost per customer when the count is missing, not zero | a missing customer count renders "not set", never $0.00 or a guessed number |

## tests/csv.test.ts — 17 tests on the usage import

| Test | Covers |
| --- | --- |
| resolveModelId › matches the display name, the id, and provider prefixes | `GPT-6.3 Astra`, `openai/gpt-6.3-astra` and `models/gemini-3.8-flash` all resolve |
| resolveModelId › keeps a versioned snapshot on its family id | `gpt-6.3-astra-2026-01-15` prices as Astra |
| resolveModelId › returns null for a model the price book does not price | no nearest-match guessing |
| parseUsageCsv › imports a normal export | three rows become two lines with the right request counts |
| parseUsageCsv › averages per-request tokens across rows of the same model | a weighted average, not the last row |
| parseUsageCsv › refuses a file without token columns instead of inventing them | the biggest input to the calculation is never guessed |
| parseUsageCsv › refuses a file with no model or request column | the error names the column it needs |
| parseUsageCsv › skips unpriced models and names them | partial import, with the skipped names in the notes |
| parseUsageCsv › fails cleanly when nothing in the file is priced | no empty report |
| parseUsageCsv › groups by team when the export has a team column | owner labels feed the team rollup |
| parseUsageCsv › caps the lines it returns and says what it left out | 10 buckets at a cap of 8, with the dropped share reported |
| parseUsageCsv › reads semicolon files and quoted values | European exports and a team name containing a comma |

| percentShares › adds to exactly 100 instead of 101 | shares of 37.5, 25, 20 and 18 print as four whole numbers that add to 100 |
| percentShares › gives the extra point to the largest remainder | three near-equal thirds still add to 100 |
| percentShares › returns nothing for no slices | no empty table rows |

Six of the intake tests cover the prompt and the parser agreeing with the code:

| Test | Covers |
| --- | --- |
| the intake prompt stays honest › lists every model in the price book | adding a model without updating the prompt fails the suite |
| the intake prompt stays honest › states every conversion the rule-based parser performs | x30, x4.33, /12, lakh and crore all appear |
| the intake prompt stays honest › gives the same token starting points the rules use | the prompt's per-task values are generated from `DEFAULT_TOKENS` |
| the intake prompt stays honest › tells the model not to do the arithmetic | prices and savings stay with the engine |
| the intake prompt stays honest › treats an empty answer as a valid one, not a broken payload | `{"lines": []}` becomes `no-lines`, and the user reads "could not find a workload" |
| Indian numbering in the rule-based parser › reads lakh and crore as the user would | 2 lakh = 200,000, 1 crore = 10,000,000 |

| monthly token totals › divides a totals column by the row's request count | 2,000,000 total input over 1,000 requests becomes 2,000 per request |
| monthly token totals › prefers per-request columns when a file carries both shapes | a stray totals column cannot override real per-request counts |
| monthly token totals › still refuses a file with neither shape | the error names both accepted column shapes |
| monthly token totals › reads a file with a byte order mark, CRLF endings and thousands separators | an Excel export imports unchanged |
| monthly token totals › skips a row whose request count is zero instead of dividing by it | no Infinity or NaN reaches the form |
