import { NextResponse } from "next/server";
import { z } from "zod";
import { computeReport } from "@/lib/engine";
import { encodeWorkload } from "@/lib/report-codec";
import { REPORT_RATE_LIMIT, getStore, hashIp } from "@/lib/store";
import { TASK_TYPE_VALUES } from "@/lib/intake/schema";

export const runtime = "nodejs";

const workloadLineSchema = z.object({
  id: z.string().max(64),
  label: z.string().trim().min(1).max(80),
  owner: z.string().trim().max(60).optional().or(z.literal("")),
  modelId: z.string().max(64),
  requestsPerMonth: z.number().finite().positive().max(500_000_000),
  inputTokens: z.number().finite().positive().max(2_000_000),
  outputTokens: z.number().finite().nonnegative().max(2_000_000),
  taskType: z.enum(TASK_TYPE_VALUES),
  quality: z.enum(["frontier", "good_enough", "cheapest"]),
  cacheableShare: z.number().min(0).max(1),
  batchShare: z.number().min(0).max(1),
});

const bodySchema = z.object({
  lines: z.array(workloadLineSchema).min(1).max(6),
  customersPerMonth: z.number().finite().positive().max(100_000_000).optional(),
});

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const store = getStore();
  const allowed = await store.hitRateLimit(
    `reports:${hashIp(ip)}`,
    REPORT_RATE_LIMIT.limit,
    REPORT_RATE_LIMIT.windowMinutes,
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many reports from this connection. Try again in an hour." },
      { status: 429 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      { error: `${issue.path.join(".") || "body"}: ${issue.message}` },
      { status: 400 },
    );
  }

  try {
    const lines = parsed.data.lines.map((line) => ({
      ...line,
      owner: line.owner || undefined,
    }));
    const report = computeReport(lines);
    // With a database the id is a short random string. Without one the workload
    // travels in the URL, so the share link still resolves after a cold start.
    const id = process.env.DATABASE_URL
      ? await store.saveReport({
          lines,
          report,
          customersPerMonth: parsed.data.customersPerMonth,
        })
      : encodeWorkload(lines, parsed.data.customersPerMonth);
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    const status = message.startsWith("Unknown model") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
