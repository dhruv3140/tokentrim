"use client";

import { useState } from "react";

type Intent = "report" | "price-alerts" | "call";

export default function LeadForm({
  reportId,
  intent,
  heading,
  blurb,
  cta,
}: {
  reportId: string;
  intent: Intent;
  heading: string;
  blurb: string;
  cta: string;
}) {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [spendBand, setSpendBand] = useState("unknown");
  const [budgetAlert, setBudgetAlert] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setStatus("busy");
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email,
          company,
          role,
          spendBand,
          reportId,
          intent,
          website: "",
          budgetAlertUsd: Number(budgetAlert.replace(/[^0-9.]/g, "")) || undefined,
        }),
      });
      const body = (await response.json()) as { ok?: boolean; emailed?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        setStatus("error");
        setMessage(body.error ?? "Could not save that. Try again.");
        return;
      }
      setStatus("done");
      setMessage(
        body.emailed
          ? "Saved. The report link is in your inbox."
          : "Saved. This deployment can only email the account owner until a sending domain is verified, so use the link above to keep your report.",
      );
    } catch {
      setStatus("error");
      setMessage("Network error. Try again.");
    }
  }

  if (status === "done") {
    return (
      <div className="card p-4 sm:p-5" role="status">
        <p className="text-sm">{message}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card p-4 sm:p-5">
      <h3 className="text-base font-semibold">{heading}</h3>
      <p className="mt-1 text-sm text-[var(--ink-dim)]">{blurb}</p>
      {intent === "price-alerts" ? (
        <div className="mt-3">
          <label className="label" htmlFor="lead-alert">
            Alert me when my monthly spend goes above (USD, optional)
          </label>
          <input
            id="lead-alert"
            className="field numeric mt-1 max-w-xs"
            inputMode="decimal"
            value={budgetAlert}
            placeholder="500"
            onChange={(event) => setBudgetAlert(event.target.value)}
            aria-describedby="lead-alert-help"
          />
          <p id="lead-alert-help" className="mt-1 text-xs text-[var(--ink-dim)]">
            A number, not a percentage, because that is what a budget review asks for.
          </p>
        </div>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="lead-email">
            Work email
          </label>
          <input
            id="lead-email"
            className="field mt-1"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="lead-company">
            Company (optional)
          </label>
          <input
            id="lead-company"
            className="field mt-1"
            value={company}
            autoComplete="organization"
            onChange={(event) => setCompany(event.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="lead-role">
            Role (optional)
          </label>
          <input
            id="lead-role"
            className="field mt-1"
            value={role}
            onChange={(event) => setRole(event.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="lead-spend">
            Monthly LLM spend
          </label>
          <select
            id="lead-spend"
            className="field mt-1"
            value={spendBand}
            onChange={(event) => setSpendBand(event.target.value)}
          >
            <option value="unknown">Prefer not to say</option>
            <option value="<1k">Under $1k</option>
            <option value="1k-10k">$1k – $10k</option>
            <option value="10k-50k">$10k – $50k</option>
            <option value="50k+">$50k+</option>
          </select>
        </div>
      </div>
      <button type="submit" className="btn btn-primary mt-4" disabled={status === "busy"}>
        {status === "busy" ? "Saving…" : cta}
      </button>
      {status === "error" ? (
        <p className="mt-2 text-sm text-[var(--danger)]" role="alert">
          {message}
        </p>
      ) : null}
      <p className="mt-2 text-xs text-[var(--ink-dim)]">
        Your email is stored with this report only. It never appears on the public page.
      </p>
    </form>
  );
}
