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

export interface IntakeProvider {
  /** Shown in the UI and the logs, e.g. "openai:gpt-6-luna". */
  name: string;
  /** Raw JSON text from the model. Validation happens in the caller. */
  extract(text: string, signal: AbortSignal): Promise<string>;
}

export const INTAKE_SYSTEM_PROMPT = `You turn a description of an LLM workload into structured lines for a cost calculator.

Rules:
- Return JSON only. No prose, no markdown fences.
- One line per distinct workload the user describes. Never invent a workload they did not mention.
- Use only these model ids: ${MODELS.map((m) => m.id).join(", ")}.
- If the user names a model that is not in that list, choose the closest current model from the same provider and add "modelId" to that line's inferred list.
- Requests are per month. Convert "40k chats a month" to 40000. Convert "200k tickets nightly" to 6000000.
- inputTokens and outputTokens are per request. If the user gives no token counts, estimate from the description and add the field name to inferred.
- cacheableShare is the fraction of input tokens that repeat on every request (system prompt, shared context), 0 to 1.
- batchShare is the fraction of requests that could wait up to 24 hours, 0 to 1.
- taskType is one of: chat, classification, summarisation, code, rag, agentic.
- quality is one of: frontier, good_enough, cheapest.
- Every field you had to guess goes into inferred. Be honest and specific: "inputTokens", "batchShare", "modelId".
- If the description is too vague to give a line, return {"lines": []}.`;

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
