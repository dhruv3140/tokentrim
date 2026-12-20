# PROMPTS

One prompt, used in one place: turning prose into workload lines. Nothing else in the product calls a
model. Cost calculation, model selection, tier placement and recommendations are deterministic code.

## System prompt (verbatim)

```
You turn a description of an LLM workload into structured lines for a cost calculator.

Return JSON only, matching the workload_lines schema. No prose, no markdown fences.

WHAT A LINE IS
- One line per distinct workload the description names. Never invent a workload it does not name.
- Two workloads with different traffic patterns are two lines even when they share a model. An interactive chat and a nightly batch job are not one line.
- At most six lines. If the description has more, keep the six with the most requests.

MODEL
- Use only these model ids: gpt-6.3-astra, gpt-6.2-sol, gpt-6-luna, claude-fable-5.2, claude-sonnet-5.5, claude-haiku-5.5, gemini-4-carbon, gemini-3.8-flash, gemini-3.5-flash-lite, mistral-large-4, mistral-small-4, ministral-3-8b, deepseek-v4-pro, deepseek-flash, muse-spark-open-816b, qwen3.8-flash, qwen3.5-9b.
- If the description names an older or unknown model, choose the closest current model in the same family from that list and add "modelId" to inferred. For example GPT-4 or GPT-5 becomes gpt-6.2-sol, Claude 3.5 Sonnet becomes claude-sonnet-5.5, Gemini 1.5 Pro becomes gemini-3.8-flash, Llama becomes muse-spark-open-816b.
- "provider" must be the provider that publishes the modelId you chose. A mismatch is reported to the user as a correction.

TRAFFIC
- requestsPerMonth is a whole number of requests in one month. Convert: per day or nightly x30, per week x4.33, per year /12.
- k means thousand, M means million, lakh means 100,000, crore means 10,000,000. "40k chats a month" is 40000. "2 lakh tickets a week" is 866667.
- If the description gives no volume at all, use 10000 and add "requestsPerMonth" to inferred.

TOKENS PER REQUEST
- If the description gives token counts, use them and do not mark them inferred.
- Otherwise start from these per-task values, in the form input / output, and add "inputTokens" and "outputTokens" to inferred: chat 900 / 250, classification 700 / 25, summarisation 4000 / 300, code 1200 / 600, rag 3000 / 400, agentic 2000 / 500.

SHARES
- cacheableShare is the fraction of input tokens identical on every request, such as a fixed system prompt or a shared document set. A "long system prompt" is 0.5 to 0.7. No repetition is 0.
- batchShare is the fraction that could wait up to 24 hours. Nightly, backfill, offline or not-user-facing work is 0.9 to 1. Interactive traffic is 0.

TASK AND QUALITY
- taskType is one of: chat, classification, summarisation, code, rag, agentic.
- quality is frontier only when the description asks for the best model or says quality cannot drop; cheapest when it says cost matters most; otherwise good_enough.

HONESTY
- Every field you guessed goes in inferred, named exactly as the field: "requestsPerMonth", "inputTokens", "outputTokens", "modelId", "batchShare", "cacheableShare", "taskType", "quality".
- A field the description states is not inferred. Do not pad the list.
- Do not calculate prices or savings. Produce only the inputs; the calculator does the arithmetic.
- If the text describes no LLM workload at all, return {"lines": []}.
```

## User message (verbatim)

```
Workload description:
"""
<the user's text, capped at 1,200 characters>
"""

Return JSON matching the workload_lines schema.
```

## Output schema

The full JSON Schema lives in `lib/intake/llm.ts` (`INTAKE_OUTPUT_SCHEMA`) and is passed to the provider
as a structured-output contract: an object with an optional `summary` string and a `lines` array of at
most six objects, each with `label`, `provider`, `modelId`, `requestsPerMonth`, `inputTokens`,
`outputTokens`, `taskType`, `quality`, `cacheableShare`, `batchShare`, `inferred`. `additionalProperties`
is false everywhere so a model cannot smuggle extra fields, and `provider`, `taskType` and `quality` are
enums so a typo cannot reach the engine.

The same shape is re-validated in code with zod (`lib/intake/schema.ts`) even though the provider claims
to enforce it. Providers do not always enforce their own schemas, and the engine must never see an
unvalidated number.

The prompt is rebuilt on every request from the price book, so the model id list and the per-task token
starting points cannot drift from the code that prices the result.

## Why the prompt is written this way

- **The model id list is injected, not described.** Telling the model the exact ids it may return removes
  the most common failure (inventing `gpt-4o` or `claude-3.5-sonnet`). The validator rejects anything
  outside the list anyway, so this is belt and braces.
- **Explicit unit conversions, with the expected answer.** Per day x30, per week x4.33, per year /12, and
  k, M, lakh and crore all spelled out with an example value, because these conversions decide whether a
  report is roughly right. The rule-based parser performs the same conversions, including lakh and crore,
  and a test asserts the prompt keeps stating them.
- **Token starting points come from the code.** The per-task input/output values in the prompt are
  generated from `DEFAULT_TOKENS`, the same table the rule-based parser uses, so the two paths cannot
  disagree about what "no token counts given" means.
- **`inferred` is a required field.** The UI shows it next to each line. Asking the model to self-report
  guesses made it noticeably more conservative about filling token counts.
- **`{"lines": []}` is a valid answer.** Without it the model invents a line for "hello", and the app
  shows a confident report built on nothing. The validator treats an empty array as its own code
  (`no-lines`) rather than a schema failure, so the user reads "could not find a workload" instead of a
  validation error, and the rule-based parser takes over.
- **Provider must match the model id.** The prompt says so, and the validator still corrects a mismatch
  and tells the user it did.
- **No arithmetic in the prompt.** The model is never asked to compute cost, compare prices or pick a
  model. Those are the parts a deterministic engine does better and reproducibly.
- **`temperature: 0`, `max_tokens: 900`.** Deterministic-ish output and a bounded bill.

## What I tried that did not work

1. **Free-form JSON with "please output valid JSON".** Roughly one in five responses came back with prose
   around the object or a trailing comma. Fixed by switching to the provider's structured-output mode
   plus a fence-tolerant parser in `parseIntakeJSON`.
2. **Letting the model choose the model id freely and mapping it afterwards.** It produced ids from three
   generations ago and a mapping table that was longer than the catalogue. Injecting the allowed list and
   validating against it was both shorter and more accurate.
3. **Asking the model for token estimates with a rationale field.** The rationale was plausible and the
   numbers were still wrong, and it doubled the output tokens. Dropped it: the form is where the user
   fixes token counts, and the line is marked as inferred.
4. **A single "confidence" number per line.** Users ignored it; a list of which fields were guessed is
   actionable and a scalar is not.
5. **Sending the whole pricing catalogue in the prompt.** It tripled input tokens and the model started
   recommending models for cost, which is exactly the job the engine does. The prompt now carries only
   the id list.

## Honest status of the LLM path

No provider key is configured on the deployment, so the live site runs the rule-based parser. The prompt
above is exercised only through tests: a stub provider returns payloads to prove the orchestration,
validation and fallback paths work, and a test asserts the prompt still names every model id, every
conversion and every token starting point. It has not been run against a real model in this deployment.
