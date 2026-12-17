# PRICING_SOURCES

Every price in the engine, with the official page it came from and the date it was checked.
All prices are USD per 1,000,000 tokens unless stated. Checked **2026-12-17**.

The engine reads from `lib/pricing.ts`. If you change a number there, change it here in the same commit.

## OpenAI

Source: https://platform.openai.com/docs/pricing — checked 2026-12-17

- gpt-6.3-astra: input $8.00 / output $40.00 — cached input $0.40, 30m cache write $10.00, 12h cache write $20.00
- gpt-6.2-sol: input $2.00 / output $10.00 — cached input $0.10, 30m write $2.50
- gpt-6-luna: input $0.10 / output $0.50 — cached input $0.01, 30m write $0.125
- Batch API: 50% of Standard for all three (page's Batch table: astra $4.00/$20.00, sol $1.00/$5.00, luna $0.05/$0.25)

## Anthropic

Source: https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17

- Claude Fable 5.2: input $8 / output $40 — cache read $0.20, 5m cache write $10 (1.25x), 1h cache write $16 (2x)
- Claude Sonnet 5.5: input $2 / output $10 — cache read $0.10, 5m write $2.50
- Claude Haiku 5.5: input $0.10 / output $0.50 for prompts up to 100,000 tokens ($0.50/$2.50 above that) — cache read $0.01, 5m write $0.125
- Batch API: 50% of standard (same page's batch table: Fable 5.2 $4/$20, Sonnet 5.5 $1/$5, Haiku 5.5 $0.05/$0.25)

## Google (Gemini)

Sources: https://ai.google.dev/gemini-api/docs/pricing and https://ai.google.dev/gemini-api/docs/batch-mode — checked 2026-12-17

- Gemini 4 Carbon: input $4.00 / output $20.00, context caching $0.20 (implicit caching only, no write premium)
- Gemini 3.8 Flash: input $0.75 / output $3.75 **promotional through 2026-12-31**, $1.50 / $7.50 from 2027-01-01; caching $0.075 now, $0.15 from 2027-01-01
- Gemini 3.5 Flash-Lite: input $0.30 / output $2.50, caching $0.03
- Batch API: 50% of the standard interactive cost ("The Gemini Batch API is designed to process large volumes of requests asynchronously at 50% of the standard cost")
- Note: Gemini 4 models are billed for thinking tokens inside the output price. The engine treats output price as inclusive, which is what the page states.

## Mistral

Source: https://docs.mistral.ai/inference/pricing — checked 2026-12-17

- Mistral Large 4: input $0.70 / output $2.10 — cached input $0.07
- Mistral Small 4: input $0.15 / output $0.60 — no cached input price published, so the caching lever is disabled for it
- Ministral 3 (8B): input $0.15 / output $0.15 — open weights
- Batch: 50% off ("Batch processing, for high-volume work, reduces the price by 50%", https://mistral.ai/pricing FAQ, checked 2026-12-17)
- Discrepancy worth flagging: that same FAQ quotes "Mistral Large costs $0.5/M in and $1.5/M out" while the docs table says $0.70/$2.10. The docs table is the billing table, so the engine uses $0.70/$2.10.

## DeepSeek

Source: https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-17

- deepseek-v4-pro: peak input $1.32 / output $3.96, cache hit $0.044; off-peak half price ($0.66 / $1.98)
- deepseek-flash (served by DeepSeek-V4.1-Flash-1214): peak input $0.30 / output $1.20, cache hit $0.006; off-peak half price
- Peak hours are 01:00-04:00 and 06:00-10:00 UTC Monday-Friday. The engine prices at peak, the conservative case, and says so on the results page.
- DeepSeek publishes two current text models, not three, so the catalog has a flagship and a small model from this provider. No mid-tier is invented.
- No batch API is published, so the batch lever is disabled for DeepSeek.

## Together (open weights)

Source: https://www.together.ai/pricing — checked 2026-12-17

- Muse Spark Open 816B A42B (Meta, open weights): input $1.25 / output $4.25 — cached input $0.15
- Qwen3.8 Flash (Alibaba, open weights): input $0.15 / output $0.47 — no cached price published
- Qwen3.5 9B (Alibaba, open weights): input $0.17 / output $0.25 — no cached price published
- No batch API is published on the pricing page, so the batch lever is disabled for Together.

## Things this file deliberately does not do

- It does not use a reseller's or aggregator's price. Every number is the provider's own list price.
- It does not estimate a missing cache or batch rate. If a provider does not publish one, the lever is off and the report says so.
- It does not apply long-context surcharges beyond what the provider publishes per model (Haiku 5.5's 100k threshold is documented above).
