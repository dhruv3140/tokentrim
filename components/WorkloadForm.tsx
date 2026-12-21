"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MODELS,
  PROVIDER_LABELS,
  QUALITY_LABELS,
  TASK_LABELS,
  TASK_TYPES,
  type ProviderId,
  type QualityRequirement,
  type TaskType,
} from "@/lib/pricing";
import type { WorkloadLine } from "@/lib/engine";
import { parseUsageCsv } from "@/lib/csv";
import { emptyLine, exampleLines } from "@/lib/defaults";

const STORAGE_KEY = "tokentrim.form.v1";
/** Kept in step with the API's zod limit and the URL codec. */
const MAX_LINES = 8;
const PROVIDERS = Object.keys(PROVIDER_LABELS) as ProviderId[];

type Notice = { tone: "info" | "warn" | "error"; text: string } | null;

function toNumber(value: string, fallback: number): number {
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : fallback;
}

export default function WorkloadForm() {
  const router = useRouter();
  const [lines, setLines] = useState<WorkloadLine[]>([emptyLine("line-1")]);
  const [customers, setCustomers] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [intake, setIntake] = useState("");
  const [intakeBusy, setIntakeBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [inferred, setInferred] = useState<Record<string, string[]>>({});
  const liveRegion = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { lines?: WorkloadLine[]; customers?: string };
        if (Array.isArray(parsed.lines) && parsed.lines.length) setLines(parsed.lines);
        if (typeof parsed.customers === "string") setCustomers(parsed.customers);
      }
    } catch {
      /* a corrupt draft is not worth an error message */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines, customers }));
    } catch {
      /* private mode: the form still works, it just will not persist */
    }
  }, [lines, customers, hydrated]);

  function update(id: string, patch: Partial<WorkloadLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setLines((current) =>
      current.length >= MAX_LINES ? current : [...current, emptyLine(`line-${Date.now().toString(36)}`)],
    );
  }

  function removeLine(id: string) {
    setLines((current) => (current.length === 1 ? current : current.filter((line) => line.id !== id)));
  }

  async function runIntake() {
    if (!intake.trim()) {
      setNotice({ tone: "warn", text: "Describe your workload first, then try again." });
      return;
    }
    setIntakeBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: intake }),
      });
      const body = (await response.json()) as {
        lines?: Array<WorkloadLine & { inferred?: string[] }>;
        source?: string;
        notice?: string | null;
        error?: string;
      };
      if (!response.ok || !body.lines) {
        setNotice({ tone: "error", text: body.error ?? "Could not read that description." });
        return;
      }
      const next = body.lines.map((line, index) => ({
        ...line,
        id: line.id || `line-${index + 1}-${Date.now().toString(36)}`,
      }));
      const inferredById = Object.fromEntries(
        next.map((line) => [line.id, line.inferred ?? []]),
      );
      setLines(
        next.map((line) => ({
          id: line.id,
          label: line.label,
          modelId: line.modelId,
          requestsPerMonth: line.requestsPerMonth,
          inputTokens: line.inputTokens,
          outputTokens: line.outputTokens,
          taskType: line.taskType,
          quality: line.quality,
          cacheableShare: line.cacheableShare,
          batchShare: line.batchShare,
        })),
      );
      setInferred(inferredById);
      setNotice({
        tone: body.source === "llm" ? "info" : "warn",
        text:
          body.notice ??
          "Fields the intake guessed are marked. Check them, then calculate.",
      });
    } catch {
      setNotice({ tone: "error", text: "Network error. The manual form below still works." });
    } finally {
      setIntakeBusy(false);
    }
  }

  async function importCsv(file: File) {
    try {
      const text = await file.text();
      const result = parseUsageCsv(text, MAX_LINES);
      if (!result.ok) {
        setNotice({ tone: "error", text: result.error ?? "That file could not be read." });
        return;
      }
      // CsvLine carries the model name as it appeared in the file; the form only
      // needs the WorkloadLine fields, so build them explicitly.
      setLines(
        result.lines.map((line) => ({
          id: line.id,
          label: line.label,
          owner: line.owner,
          modelId: line.modelId,
          requestsPerMonth: line.requestsPerMonth,
          inputTokens: line.inputTokens,
          outputTokens: line.outputTokens,
          taskType: line.taskType,
          quality: line.quality,
          cacheableShare: line.cacheableShare,
          batchShare: line.batchShare,
        })),
      );
      setInferred({});
      setNotice({
        tone: result.unmatchedModels.length || result.dropped ? "warn" : "info",
        text: `Read ${result.rowCount} rows into ${result.lines.length} ${result.lines.length === 1 ? "line" : "lines"}. ${result.notes.join(" ")}`,
      });
    } catch {
      setNotice({ tone: "error", text: "That file could not be read." });
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const customerCount = Number(customers.replace(/,/g, ""));
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lines,
          customersPerMonth:
            Number.isFinite(customerCount) && customerCount > 0 ? customerCount : undefined,
        }),
      });
      const body = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !body.id) {
        setNotice({ tone: "error", text: body.error ?? "Could not build the report." });
        return;
      }
      router.push(`/report/${body.id}`);
    } catch {
      setNotice({ tone: "error", text: "Network error. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <section className="card p-4 sm:p-5" aria-labelledby="intake-heading">
        <h2 id="intake-heading" className="text-base font-semibold">
          Describe it in plain English
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-dim)]">
          One sentence per workload is enough. We fill the form and mark anything we had to guess.
        </p>
        <label htmlFor="intake" className="sr-only">
          Describe your LLM workload
        </label>
        <textarea
          id="intake"
          className="field mt-3 min-h-24"
          maxLength={1200}
          value={intake}
          onChange={(event) => setIntake(event.target.value)}
          placeholder="We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={runIntake} disabled={intakeBusy}>
            {intakeBusy ? "Reading…" : "Fill the form for me"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setLines(exampleLines());
              setInferred({});
              setNotice({ tone: "info", text: "Loaded the example workload. Edit anything you like." });
            }}
          >
            Load example
          </button>
          <label className="btn cursor-pointer">
            Import a usage CSV
            <input
              id="usage-csv"
              type="file"
              accept=".csv,text/csv,text/plain"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importCsv(file);
                event.target.value = "";
              }}
            />
          </label>
          <span className="text-xs text-[var(--ink-dim)]">No login. Nothing saved until you ask.</span>
        </div>
        <p className="mt-2 text-xs text-[var(--ink-dim)]">
          The CSV needs a model column, a requests column, and per-request input_tokens and
          output_tokens. A team or project column becomes the team rollup.{" "}
          <a className="underline" href="/usage-sample.csv" download>
            Sample file
          </a>
          .
        </p>
      </section>

      <div aria-live="polite" ref={liveRegion}>
        {notice ? (
          <p
            className={`card px-4 py-3 text-sm ${
              notice.tone === "error"
                ? "border-[var(--danger)] text-[var(--danger)]"
                : notice.tone === "warn"
                  ? "text-[#e8d48a]"
                  : "text-[var(--ink-dim)]"
            }`}
          >
            {notice.text}
          </p>
        ) : null}
      </div>

      <div className="space-y-4">
        {lines.map((line, index) => {
          const lineInferred = inferred[line.id] ?? [];
          return (
            <fieldset key={line.id} className="card p-4 sm:p-5">
              <legend className="px-1 text-sm font-semibold">
                Line {index + 1}
                {line.label ? ` — ${line.label}` : ""}
              </legend>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={`${line.id}-label`}>
                    What is this line for?
                  </label>
                  <input
                    id={`${line.id}-label`}
                    className="field mt-1"
                    value={line.label}
                    maxLength={80}
                    onChange={(event) => update(line.id, { label: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor={`${line.id}-owner`}>
                    Team or project (optional)
                  </label>
                  <input
                    id={`${line.id}-owner`}
                    className="field mt-1"
                    value={line.owner ?? ""}
                    maxLength={60}
                    placeholder="Support, Search, Billing…"
                    onChange={(event) => update(line.id, { owner: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor={`${line.id}-model`}>
                    Current model
                  </label>
                  <select
                    id={`${line.id}-model`}
                    className="field mt-1"
                    value={line.modelId}
                    onChange={(event) => update(line.id, { modelId: event.target.value })}
                  >
                    {PROVIDERS.map((provider) => (
                      <optgroup key={provider} label={PROVIDER_LABELS[provider]}>
                        {MODELS.filter((model) => model.provider === provider).map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label" htmlFor={`${line.id}-requests`}>
                    Requests per month
                  </label>
                  <input
                    id={`${line.id}-requests`}
                    className="field numeric mt-1"
                    inputMode="numeric"
                    value={line.requestsPerMonth}
                    aria-invalid={line.requestsPerMonth <= 0}
                    onChange={(event) =>
                      update(line.id, { requestsPerMonth: toNumber(event.target.value, 0) })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor={`${line.id}-input`}>
                      Input tokens
                    </label>
                    <input
                      id={`${line.id}-input`}
                      className="field numeric mt-1"
                      inputMode="numeric"
                      value={line.inputTokens}
                      onChange={(event) =>
                        update(line.id, { inputTokens: toNumber(event.target.value, 0) })
                      }
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor={`${line.id}-output`}>
                      Output tokens
                    </label>
                    <input
                      id={`${line.id}-output`}
                      className="field numeric mt-1"
                      inputMode="numeric"
                      value={line.outputTokens}
                      onChange={(event) =>
                        update(line.id, { outputTokens: toNumber(event.target.value, 0) })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor={`${line.id}-task`}>
                    Task type
                  </label>
                  <select
                    id={`${line.id}-task`}
                    className="field mt-1"
                    value={line.taskType}
                    onChange={(event) =>
                      update(line.id, { taskType: event.target.value as TaskType })
                    }
                  >
                    {TASK_TYPES.map((task) => (
                      <option key={task} value={task}>
                        {TASK_LABELS[task]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${line.id}-quality`}>
                    Quality requirement
                  </label>
                  <select
                    id={`${line.id}-quality`}
                    className="field mt-1"
                    value={line.quality}
                    onChange={(event) =>
                      update(line.id, { quality: event.target.value as QualityRequirement })
                    }
                  >
                    {(Object.keys(QUALITY_LABELS) as QualityRequirement[]).map((quality) => (
                      <option key={quality} value={quality}>
                        {QUALITY_LABELS[quality]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label" htmlFor={`${line.id}-cache`}>
                    Repeated prefix: {Math.round(line.cacheableShare * 100)}%
                  </label>
                  <input
                    id={`${line.id}-cache`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(line.cacheableShare * 100)}
                    className="mt-2 w-full accent-[var(--accent)]"
                    onChange={(event) =>
                      update(line.id, { cacheableShare: Number(event.target.value) / 100 })
                    }
                    aria-describedby={`${line.id}-cache-help`}
                  />
                  <p id={`${line.id}-cache-help`} className="text-xs text-[var(--ink-dim)]">
                    Share of the prompt that repeats every request, like a system prompt.
                  </p>
                </div>
                <div>
                  <label className="label" htmlFor={`${line.id}-batch`}>
                    Can wait 24h: {Math.round(line.batchShare * 100)}%
                  </label>
                  <input
                    id={`${line.id}-batch`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(line.batchShare * 100)}
                    className="mt-2 w-full accent-[var(--accent)]"
                    onChange={(event) =>
                      update(line.id, { batchShare: Number(event.target.value) / 100 })
                    }
                    aria-describedby={`${line.id}-batch-help`}
                  />
                  <p id={`${line.id}-batch-help`} className="text-xs text-[var(--ink-dim)]">
                    Nightly jobs and backfills usually qualify for batch pricing.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {lineInferred.length ? (
                    <span className="chip chip-warn">Inferred: {lineInferred.join(", ")}</span>
                  ) : (
                    <span className="chip">All fields as entered</span>
                  )}
                </div>
                {lines.length > 1 ? (
                  <button
                    type="button"
                    className="btn text-sm"
                    onClick={() => removeLine(line.id)}
                    aria-label={`Remove line ${index + 1}`}
                  >
                    Remove line
                  </button>
                ) : null}
              </div>
            </fieldset>
          );
        })}
      </div>

      <div className="card p-4 sm:p-5">
        <label className="label" htmlFor="customers">
          Active customers a month (optional)
        </label>
        <input
          id="customers"
          className="field numeric mt-1 max-w-xs"
          inputMode="numeric"
          value={customers}
          onChange={(event) => setCustomers(event.target.value)}
          aria-describedby="customers-help"
        />
        <p id="customers-help" className="mt-1 text-xs text-[var(--ink-dim)]">
          We use it to show cost per active customer. Leave it blank and we skip that number
          rather than guess it.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn" onClick={addLine} disabled={lines.length >= MAX_LINES}>
          Add another line
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Calculating…" : "Show my savings"}
        </button>
      </div>
    </form>
  );
}
