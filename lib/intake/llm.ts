/**
 * LLM intake provider abstraction.
 *
 * Two rules shape this file:
 *   1. The model never does arithmetic. It only turns prose into structured
 *      lines; the cost engine does the maths.
 *   2. No key, no provider. The app must be fully usable with AI switched off,
 *      so `configuredProvider` returns null and the caller falls back.
 */
import { MODELS } from "../pricing";
import { DEFAULT_TOKENS } from "./deterministic";
import { TASK_TYPES } from "../pricing";

export interface IntakeProvider {
  /** Shown in the UI and the logs, e.g. "openai:gpt-6-luna". */
  name: string;
  /** Raw JSON text from the model. Validation happens in the caller. */
  extract(text: string, signal: AbortSignal): Promise<string>;
}

/** One source of truth for the token starting points, shared with the rule-based parser. */
const TOKEN_GUIDE = TASK_TYPES.map(
  (task) => `${task} ${DEFAULT_TOKENS[task].input} / ${DEFAULT_TOKENS[task].output}`,
).join(", ");

export const INTAKE_SYSTEM_PROMPT = `You turn a description of an LLM workload into structured lines for a cost calculator.

Return JSON only, matching the workload_lines schema. No prose, no markdown fences.

WHAT A LINE IS
- One line per distinct workload the description names. Never invent a workload it does not name.
- Two workloads with different traffic patterns are two lines even when they share a model. An interactive chat and a nightly batch job are not one line.
- At most six lines. If the description has more, keep the six with the most requests.

MODEL
- Use only these model ids: ${MODELS.map((m) => m.id).join(", ")}.
- If the description names an older or unknown model, choose the closest current model in the same family from that list and add "modelId" to inferred. For example GPT-4 or GPT-5 becomes gpt-6.2-sol, Claude 3.5 Sonnet becomes claude-sonnet-5.5, Gemini 1.5 Pro becomes gemini-3.8-flash, Llama becomes muse-spark-open-816b.
- "provider" must be the provider that publishes the modelId you chose. A mismatch is reported to the user as a correction.

TRAFFIC
- requestsPerMonth is a whole number of requests in one month. Convert: per day or nightly x30, per week x4.33, per year /12.
- k means thousand, M means million, lakh means 100,000, crore means 10,000,000. "40k chats a month" is 40000. "2 lakh tickets a week" is 866667.
- If the description gives no volume at all, use 10000 and add "requestsPerMonth" to inferred.

TOKENS PER REQUEST
- If the description gives token counts, use them and do not mark them inferred.
- Otherwise start from these per-task values, in the form input / output, and add "inputTokens" and "outputTokens" to inferred: ${TOKEN_GUIDE}.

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
- If the text describes no LLM workload at all, return {"lines": []}.`;

export const INTAKE_OUTPUT_SCHEMA = {
  name: "workload_lines",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["lines"],
    properties: {
      summary: { type: "string", maxLength: 240 },
      lines: {
        type: "array",
        maxItems: 6,
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "label",
            "provider",
            "modelId",
            "requestsPerMonth",
            "inputTokens",
            "outputTokens",
            "taskType",
            "quality",
            "cacheableShare",
            "batchShare",
            "inferred",
          ],
          properties: {
            label: { type: "string" },
            provider: {
              type: "string",
              enum: ["openai", "anthropic", "google", "mistral", "deepseek", "together"],
            },
            modelId: { type: "string" },
            requestsPerMonth: { type: "number" },
            inputTokens: { type: "number" },
            outputTokens: { type: "number" },
            taskType: {
              type: "string",
              enum: ["chat", "classification", "summarisation", "code", "rag", "agentic"],
            },
            quality: { type: "string", enum: ["frontier", "good_enough", "cheapest"] },
            cacheableShare: { type: "number" },
            batchShare: { type: "number" },
            inferred: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
  },
} as const;

export function buildIntakePrompt(text: string): string {
  return `Workload description:\n"""\n${text}\n"""\n\nReturn JSON matching the workload_lines schema.`;
}

function openAiStyle(baseUrl: string, apiKey: string, model: string, label: string): IntakeProvider {
  return {
    name: `${label}:${model}`,
    async extract(text, signal) {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 900,
          response_format: { type: "json_schema", json_schema: INTAKE_OUTPUT_SCHEMA },
          messages: [
            { role: "system", content: INTAKE_SYSTEM_PROMPT },
            { role: "user", content: buildIntakePrompt(text) },
          ],
        }),
      });
      if (!response.ok) throw new Error(`llm-http-${response.status}`);
      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = body.choices?.[0]?.message?.content;
      if (!content) throw new Error("llm-empty-response");
      return content;
    },
  };
}

export function createOpenAiProvider(apiKey: string, model = "gpt-6-luna"): IntakeProvider {
  return openAiStyle("https://api.openai.com/v1", apiKey, model, "openai");
}

export function createGeminiProvider(apiKey: string, model = "gemini-3.5-flash-lite"): IntakeProvider {
  return {
    name: `google:${model}`,
    async extract(text, signal) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          signal,
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: INTAKE_SYSTEM_PROMPT }] },
            contents: [{ role: "user", parts: [{ text: buildIntakePrompt(text) }] }],
            generationConfig: {
              temperature: 0,
              maxOutputTokens: 900,
              responseMimeType: "application/json",
              responseSchema: INTAKE_OUTPUT_SCHEMA.schema,
            },
          }),
        },
      );
      if (!response.ok) throw new Error(`llm-http-${response.status}`);
      const body = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const content = body.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!content) throw new Error("llm-empty-response");
      return content;
    },
  };
}

/** Reads the deployment's configuration. Null means "no key": the product still works. */
export function configuredProvider(
  env: Record<string, string | undefined> = process.env,
): IntakeProvider | null {
  const apiKey = env.INTAKE_LLM_API_KEY;
  if (!apiKey) return null;
  const model = env.INTAKE_LLM_MODEL;
  const kind = (env.INTAKE_LLM_PROVIDER ?? "openai").toLowerCase();
  if (kind === "google" || kind === "gemini") {
    return createGeminiProvider(apiKey, model || "gemini-3.5-flash-lite");
  }
  return createOpenAiProvider(apiKey, model || "gpt-6-luna");
}
