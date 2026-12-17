import { NextResponse } from "next/server";
import { z } from "zod";
import { sendReportEmail } from "@/lib/email";
import { LEAD_RATE_LIMIT, getStore, hashIp } from "@/lib/store";

export const runtime = "nodejs";

const bodySchema = z.object({
  email: z.string().trim().email().max(200),
  company: z.string().trim().max(120).optional().or(z.literal("")),
  role: z.string().trim().max(120).optional().or(z.literal("")),
  spendBand: z.enum(["<1k", "1k-10k", "10k-50k", "50k+", "unknown"]).optional(),
  reportId: z.string().trim().max(32).optional().or(z.literal("")),
  intent: z.enum(["report", "price-alerts", "call"]).default("report"),
  budgetAlertUsd: z.number().finite().positive().max(10_000_000).optional(),
  /** Hidden field: bots fill it, people never see it. */
  website: z.string().max(0).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const store = getStore();
  const allowed = await store.hitRateLimit(
    `leads:${hashIp(ip)}`,
    LEAD_RATE_LIMIT.limit,
    LEAD_RATE_LIMIT.windowMinutes,
  );
  if (!allowed) {
    return NextResponse.json({ error: "Too many submissions. Try again later." }, { status: 429 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (parsed.data.website) {
    return NextResponse.json({ ok: true, emailed: false });
  }

  const report = parsed.data.reportId ? await store.getReport(parsed.data.reportId) : null;
  await store.addLead({
    reportId: report?.id ?? null,
    email: parsed.data.email,
    company: parsed.data.company || undefined,
    role: parsed.data.role || undefined,
    spendBand: parsed.data.spendBand,
    intent: parsed.data.intent,
    ipHash: hashIp(ip),
    budgetAlertUsd: parsed.data.budgetAlertUsd,
  });

  let emailed = false;
  let emailNote: string | undefined;
  if (report && parsed.data.intent === "report") {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;
    const result = await sendReportEmail({
      to: parsed.data.email,
      reportUrl: `${site}/report/${report.id}`,
      monthlySavings: report.report.monthlySavings,
    });
    emailed = result.sent;
    emailNote = result.reason;
  }

  return NextResponse.json({ ok: true, emailed, emailNote });
}
