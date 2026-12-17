import { NextResponse } from "next/server";
import { MAX_INTAKE_CHARS, extractWorkload } from "@/lib/intake";
import { DAILY_LLM_REQUEST_CAP, DAILY_LLM_SPEND_CAP_USD, INTAKE_RATE_LIMIT, getStore, hashIp } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 20;

/** Rough cost of one intake call, used for the daily spend cap. */
const ESTIMATED_CALL_USD = 0.002;

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const store = getStore();
  const allowed = await store.hitRateLimit(
    `intake:${hashIp(ip)}`,
    INTAKE_RATE_LIMIT.limit,
    INTAKE_RATE_LIMIT.windowMinutes,
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many AI intake requests from this connection. The manual form still works." },
      { status: 429 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const text = typeof (json as { text?: unknown })?.text === "string" ? (json as { text: string }).text : "";
  if (!text.trim()) {
    return NextResponse.json({ error: "Describe your workload first." }, { status: 400 });
  }
  if (text.length > MAX_INTAKE_CHARS) {
    return NextResponse.json(
      { error: `Keep the description under ${MAX_INTAKE_CHARS} characters.` },
      { status: 413 },
    );
  }

  const spend = await store.spendTodayUsd();
  const outcome = await extractWorkload(text, {
    allowLlm: () => spend < DAILY_LLM_SPEND_CAP_USD && DAILY_LLM_REQUEST_CAP > 0,
  });
  if (outcome.source === "llm") {
    await store.recordSpend(ESTIMATED_CALL_USD);
  }

  return NextResponse.json({
    lines: outcome.lines,
    source: outcome.source,
    notice: outcome.notice,
  });
}
