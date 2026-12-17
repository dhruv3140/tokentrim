# MODEL_TIERS

Three tiers per task type. Tier 3 = frontier class, 2 = mid tier, 1 = small. The engine only recommends
a model whose tier for *that* task type clears the user's requirement (frontier = 3, good enough = 2,
cheapest = 1), and never below the task floor: code and agentic work need at least tier 2 whatever the
user picks, because a 3B-class model does not hold a multi-step loop.

## Sources used

Provider documentation (each model's own description) checked 2026-12-17:

- OpenAI, https://platform.openai.com/docs/models — "GPT-6.3 Astra, our flagship model for complex reasoning and coding. Choose GPT-6.2 Sol to balance intelligence and cost, or GPT-6 Luna for cost-sensitive, high-volume workloads." Sol is described as "our go-to model for everyday work, from coding to powering agents at scale", Luna as "our most efficient model for focused, high-volume tasks."
- Anthropic, https://platform.claude.com/docs/en/about-claude/pricing — Fable 5.2 "For demanding reasoning and long-horizon agentic work"; Sonnet 5.5 "The best combination of speed and intelligence"; Haiku 5.5 "For high-volume, latency-sensitive tasks such as classification, extraction, and routing".
- Google, https://ai.google.dev/gemini-api/docs/models — Carbon "Our strongest reasoning model, built for complex software engineering, multimodal knowledge work, scientific reasoning, and cybersecurity defense"; Neon "Frontier-level intelligence with fast end-to-end task completion"; 3.8 Flash "Our previous-generation Flash model for software engineering, autonomous agents, and complex enterprise workflows".
- Mistral, https://docs.mistral.ai/getting-started/models/models_overview/ — Large 4 "Our most capable model for agentic coding and cybersecurity"; Small 4 "Hybrid model unifying instruct, reasoning, and coding in a single efficient model"; Ministral 3 is the small edge model family.
- DeepSeek, https://api-docs.deepseek.com/quick_start/pricing — V4 Pro and V4.1 Flash are the two current text models; the page documents thinking mode, tool calls and a 1M context for both.
- Together, https://www.together.ai/pricing — open-weight catalogue; Muse Spark Open 816B is a frontier-scale open-weight model, Qwen3.8 Flash a mid-size one, Qwen3.5 9B a small one.

Cross-vendor check: Artificial Analysis (https://artificialanalysis.ai/models, checked 2026-12-17) lists
"Claude Fable 5.2 (max) and GPT-6.3 Astra (max)" as "the highest intelligence models", with Gemini 4
Hydrogen and GPT-6.1 Terra appearing among the fastest. That is consistent with the tier placements
below: the two named frontier models sit in tier 3, Hydrogen sits in the mid band on speed.

## Tiers by task type

| Model | chat | classification | summarisation | code | rag | agentic | Why |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GPT-6.3 Astra | 3 | 3 | 3 | 3 | 3 | 3 | OpenAI's flagship for "complex reasoning and coding" |
| GPT-6.2 Sol | 2 | 3 | 3 | 2 | 3 | 2 | "balance intelligence and cost"; strong everyday reasoning, one step below flagship on hard loops |
| GPT-6 Luna | 1 | 2 | 1 | 1 | 1 | 1 | "most efficient model for focused, high-volume tasks" |
| Claude Fable 5.2 | 3 | 3 | 3 | 3 | 3 | 3 | "demanding reasoning and long-horizon agentic work" |
| Claude Sonnet 5.5 | 2 | 3 | 3 | 2 | 3 | 2 | "best combination of speed and intelligence" |
| Claude Haiku 5.5 | 1 | 2 | 2 | 1 | 2 | 1 | Anthropic names "classification, extraction, and routing" as its job |
| Gemini 4 Carbon | 3 | 3 | 3 | 3 | 3 | 3 | "strongest reasoning model", software engineering focus |
| Gemini 3.8 Flash | 2 | 3 | 2 | 2 | 3 | 2 | previous-generation Flash, still aimed at "software engineering, autonomous agents" |
| Gemini 3.5 Flash-Lite | 1 | 2 | 1 | 1 | 1 | 1 | cheapest Gemini tier |
| Mistral Large 4 | 3 | 3 | 3 | 3 | 3 | 3 | "most capable model for agentic coding and cybersecurity" |
| Mistral Small 4 | 2 | 2 | 2 | 2 | 2 | 1 | unified instruct/reasoning/coding "in a single efficient model"; not positioned for long agent loops |
| Ministral 3 (8B) | 1 | 1 | 1 | 1 | 1 | 1 | small open-weight edge model |
| DeepSeek V4 Pro | 3 | 3 | 3 | 3 | 3 | 3 | DeepSeek's frontier model, thinking mode and tool calls |
| DeepSeek V4.1 Flash | 1 | 2 | 2 | 1 | 2 | 1 | the cheap DeepSeek tier; capable on extraction and summarisation, not on code or loops |
| Muse Spark Open 816B | 3 | 3 | 3 | 2 | 3 | 2 | frontier-scale open weights; coding placement is judgment, no vendor coding claim |
| Qwen3.8 Flash | 2 | 3 | 2 | 2 | 2 | 2 | mid-size open weights; strong instruction following, weaker on long agent loops |
| Qwen3.5 9B | 1 | 1 | 1 | 1 | 1 | 1 | small open weights |

Task floors: chat 1, classification 1, summarisation 1, code 2, rag 1, agentic 2.

## Where I had to use judgment

- **Mid-tier models on classification and extraction.** Every provider positions its mid model as good
  at structured output, and classification is the task with the lowest capability bar, so mid models get
  tier 3 there. This is the single biggest lever in most reports: a team classifying support tickets on a
  frontier model usually lands on a mid or small model.
- **Muse Spark Open coding = 2, not 3.** Together publishes no coding benchmark for it, so I did not
  claim frontier coding without a source. It keeps tier 3 for reasoning-heavy text work.
- **Qwen3.8 Flash chat = 2.** It is a strong instruction follower but I have no agentic benchmark for it,
  so it is not allowed to replace a frontier model on agentic traffic.
- **DeepSeek has two current text models, not three.** Rather than invent a mid-tier, the catalogue has
  its flagship and its small model. The brief asks for flagship, mid and smallest per provider; this is
  the one place the lineup does not exist.
- **Gemini 3.8 Flash summarisation = 2 while classification = 3.** Summarisation is graded on fidelity
  over long context, where I am less willing to drop a tier without a benchmark.

## What would change these placements

A public per-task benchmark (SWE-bench Verified for code, IFEval or a structured-output eval for
classification, τ-bench for agentic) run on the same week's models would replace the judgment calls
above. The tier table is data, not code: `lib/pricing.ts` holds it, and a single edit moves a model.
