# PROMPTS

One prompt, used in one place: turning prose into workload lines. Nothing else in the product calls a
model. Cost calculation, model selection, tier placement and recommendations are deterministic code.

## System prompt (verbatim)

```
You turn a description of an LLM workload into structured lines for a cost calculator.

Rules:
- Return JSON only. No prose, no markdown fences.
- One line per distinct workload the user describes. Never invent a workload they did not mention.
- Use only these model ids: <the 17 ids from lib/pricing.ts, injected at build time>.
- If the user names a model that is not in that list, choose the closest current model from the same
  provider and add "modelId" to that line's inferred list.
- Requests are per month. Convert "40k chats a month" to 40000. Convert "200k tickets nightly" to
  6000000.
- inputTokens and outputTokens are per request. If the user gives no token counts, estimate from the
  description and add the field name to inferred.
- cacheableShare is the fraction of input tokens that repeat on every request (system prompt, shared
  context), 0 to 1.
- batchShare is the fraction of requests that could wait up to 24 hours, 0 to 1.
- taskType is one of: chat, classification, summarisation, code, rag, agentic.
- quality is one of: frontier, good_enough, cheapest.
- Every field you had to guess goes into inferred. Be honest and specific: "inputTokens", "batchShare",
  "modelId".
- If the description is too vague to give a line, return {"lines": []}.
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

## Why the prompt is written this way

- **The model id list is injected, not described.** Telling the model the exact ids it may return removes
  the most common failure (inventing `gpt-4o` or `claude-3.5-sonnet`). The validator rejects anything
  outside the list anyway, so this is belt and braces.
- **Explicit unit conversions in the prompt.** "40k chats a month" and "200k tickets nightly" are the two
  conversions that decide whether a report is roughly right. Both are spelled out with the expected
  output value.
- **`inferred` is a required field.** The UI shows it next to each line. Asking the model to self-report
  guesses made it noticeably more conservative about filling token counts.
- **`{"lines": []}` is a valid answer.** Without it the model invents a line for "hello", and the app
  shows a confident report built on nothing.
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
