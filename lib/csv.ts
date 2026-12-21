/**
 * Import a provider usage export as CSV.
 *
 * The point is to stop asking people to type numbers they already have. The
 * parser is deliberately strict about what it will and will not infer: it maps
 * model names onto the price book, and when it cannot, it says which names it
 * skipped instead of guessing a price. It never invents token counts.
 */
import type { WorkloadLine } from "./engine";
import { MODELS } from "./pricing";

export interface CsvLine extends WorkloadLine {
  /** The model name exactly as it appeared in the file. */
  sourceModel: string;
}

export interface CsvImport {
  ok: boolean;
  lines: CsvLine[];
  rowCount: number;
  /** Distinct model names in the file that we could not match to the price book. */
  unmatchedModels: string[];
  /** Set when the file had more lines than the form can hold. */
  dropped: { count: number; requestShare: number } | null;
  error?: string;
  notes: string[];
}

const MODEL_KEYS = ["model", "modelname", "modelid", "modelused", "name"];
const REQUEST_KEYS = ["requests", "requestcount", "calls", "callcount", "requestsmonth", "count", "n"];
const INPUT_KEYS = ["inputtokens", "prompttokens", "input", "tokensin", "prompt"];
const OUTPUT_KEYS = ["outputtokens", "completiontokens", "output", "tokensout", "completion"];
// Some exports give monthly token totals instead of per-request counts.
const TOTAL_INPUT_KEYS = [
  "totalinputtokens",
  "inputtokenstotal",
  "inputtokenstotals",
  "totalprompttokens",
  "prompttokenstotal",
  "totalinput",
];
const TOTAL_OUTPUT_KEYS = [
  "totaloutputtokens",
  "outputtokenstotal",
  "outputtokenstotals",
  "totalcompletiontokens",
  "completiontokenstotal",
  "totaloutput",
];
const OWNER_KEYS = ["team", "project", "owner", "app", "feature", "workspace"];

function normaliseHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function splitRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      cells.push(cell);
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  return cells.map((value) => value.trim());
}

function pick(headers: string[], keys: string[]): number {
  for (const key of keys) {
    const index = headers.indexOf(key);
    if (index !== -1) return index;
  }
  return -1;
}

function toNumber(value: string): number {
  const cleaned = value.replace(/[^0-9.\-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** "GPT-6.3 Astra", "openai/gpt-6.3-astra", "models/gemini-3.8-flash-001" all resolve. */
export function resolveModelId(raw: string): string | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/^.*\//, "")
    .replace(/^models\./, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return null;
  for (const model of MODELS) {
    const id = model.id.toLowerCase();
    const name = model.name.toLowerCase().replace(/\s+/g, "");
    if (cleaned === id || cleaned === name) return model.id;
  }
  // Versioned snapshots such as gpt-6.3-astra-2026-01-15 keep the family id.
  let best: { id: string; length: number } | null = null;
  for (const model of MODELS) {
    const id = model.id.toLowerCase();
    if (cleaned.startsWith(id) && (!best || id.length > best.length)) {
      best = { id: model.id, length: id.length };
    }
  }
  return best?.id ?? null;
}

export function parseUsageCsv(text: string, maxLines = 8): CsvImport {
  const empty: CsvImport = {
    ok: false,
    lines: [],
    rowCount: 0,
    unmatchedModels: [],
    dropped: null,
    notes: [],
  };

  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (rawLines.length < 2) {
    return { ...empty, error: "That file has no data rows. It needs a header row and at least one row under it." };
  }

  const delimiter = rawLines[0].includes("\t") ? "\t" : rawLines[0].split(";").length > rawLines[0].split(",").length ? ";" : ",";
  const headers = splitRow(rawLines[0], delimiter).map(normaliseHeader);
  const modelIndex = pick(headers, MODEL_KEYS);
  const requestIndex = pick(headers, REQUEST_KEYS);
  const inputIndex = pick(headers, INPUT_KEYS);
  const outputIndex = pick(headers, OUTPUT_KEYS);
  const totalInputIndex = pick(headers, TOTAL_INPUT_KEYS);
  const totalOutputIndex = pick(headers, TOTAL_OUTPUT_KEYS);
  const hasInput = inputIndex !== -1 || totalInputIndex !== -1;
  const hasOutput = outputIndex !== -1 || totalOutputIndex !== -1;
  const ownerIndex = pick(headers, OWNER_KEYS);

  if (modelIndex === -1 || requestIndex === -1) {
    return {
      ...empty,
      error:
        "That file needs a model column and a requests column. Accepted names include model, model_name, requests, request_count and calls.",
    };
  }
  if (!hasInput || !hasOutput) {
    return {
      ...empty,
      error:
        "That file has no token columns, so it cannot be priced. Add input_tokens and output_tokens per request, or total_input_tokens and total_output_tokens alongside a request count, or type the workload into the form.",
    };
  }

  const buckets = new Map<
    string,
    {
      modelId: string;
      sourceModel: string;
      owner?: string;
      requests: number;
      inputTokens: number;
      outputTokens: number;
    }
  >();
  const unmatched = new Set<string>();
  let rowCount = 0;

  for (const line of rawLines.slice(1)) {
    const cells = splitRow(line, delimiter);
    const sourceModel = (cells[modelIndex] ?? "").trim();
    if (!sourceModel) continue;
    rowCount += 1;
    const requests = toNumber(cells[requestIndex] ?? "");
    if (requests <= 0) continue;
    const modelId = resolveModelId(sourceModel);
    if (!modelId) {
      unmatched.add(sourceModel);
      continue;
    }
    const owner = ownerIndex === -1 ? undefined : (cells[ownerIndex] ?? "").trim() || undefined;
    const key = `${modelId}::${owner ?? ""}`;
    const current = buckets.get(key) ?? {
      modelId,
      sourceModel,
      owner,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
    };
    // Per-request columns win when both shapes are present; a totals column is
    // divided by that row's requests so the engine still sees tokens per request.
    const inputPerRequest =
      inputIndex !== -1 && (cells[inputIndex] ?? "").trim() !== ""
        ? toNumber(cells[inputIndex] ?? "")
        : totalInputIndex !== -1
          ? toNumber(cells[totalInputIndex] ?? "") / requests
          : 0;
    const outputPerRequest =
      outputIndex !== -1 && (cells[outputIndex] ?? "").trim() !== ""
        ? toNumber(cells[outputIndex] ?? "")
        : totalOutputIndex !== -1
          ? toNumber(cells[totalOutputIndex] ?? "") / requests
          : 0;
    current.requests += requests;
    current.inputTokens += inputPerRequest * requests;
    current.outputTokens += outputPerRequest * requests;
    buckets.set(key, current);
  }

  if (buckets.size === 0) {
    return {
      ...empty,
      rowCount,
      unmatchedModels: [...unmatched],
      error: unmatched.size
        ? `None of the models in that file are in the price book (${[...unmatched].slice(0, 4).join(", ")}). Nothing was imported.`
        : "No row had a positive request count. Nothing was imported.",
    };
  }

  const ordered = [...buckets.values()].sort((a, b) => b.requests - a.requests);
  const kept = ordered.slice(0, maxLines);
  const dropped = ordered.slice(maxLines);
  const totalRequests = ordered.reduce((sum, bucket) => sum + bucket.requests, 0);
  const droppedRequests = dropped.reduce((sum, bucket) => sum + bucket.requests, 0);

  const lines: CsvLine[] = kept.map((bucket, index) => ({
    id: `csv-${index + 1}-${bucket.modelId}`,
    label: bucket.owner ? `${bucket.owner} on ${bucket.sourceModel}` : bucket.sourceModel,
    owner: bucket.owner,
    modelId: bucket.modelId,
    requestsPerMonth: Math.round(bucket.requests),
    inputTokens: Math.max(1, Math.round(bucket.inputTokens / bucket.requests)),
    outputTokens: Math.round(bucket.outputTokens / bucket.requests),
    taskType: "chat",
    quality: "good_enough",
    cacheableShare: 0,
    batchShare: 0,
    sourceModel: bucket.sourceModel,
  }));

  const notes = [
    totalInputIndex !== -1 || totalOutputIndex !== -1
      ? "This file reports monthly token totals, so they were divided by each row's request count to get tokens per request."
      : "Token columns were read as tokens per request, and averaged across each model's rows.",
    "Task type starts as chat and the quality bar as good enough. Change them per line; that is what decides how far a model can move.",
    "Repeated-prefix and batch shares start at zero, because a usage export does not record them.",
  ];
  if (dropped.length) {
    notes.push(
      `${dropped.length} smaller ${dropped.length === 1 ? "line was" : "lines were"} left out to fit the form: ${Math.round((droppedRequests / totalRequests) * 100)}% of the requests in the file.`,
    );
  }
  if (unmatched.size) {
    notes.push(`Skipped, no published price: ${[...unmatched].join(", ")}.`);
  }

  return {
    ok: true,
    lines,
    rowCount,
    unmatchedModels: [...unmatched],
    dropped: dropped.length
      ? { count: dropped.length, requestShare: droppedRequests / totalRequests }
      : null,
    notes,
  };
}
