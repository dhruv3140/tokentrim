import { ImageResponse } from "next/og";
import { getStore } from "@/lib/store";
import { decodeWorkload } from "@/lib/report-codec";
import { computeReport } from "@/lib/engine";
import { usd } from "@/lib/format";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TokenTrim LLM cost report";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const stored = await getStore().getReport(id);
  let report = stored?.report;
  if (!report) {
    const decoded = decodeWorkload(id);
    if (decoded) {
      try {
        report = computeReport(decoded.lines);
      } catch {
        report = undefined;
      }
    }
  }
  const headline = report
    ? report.verdict === "already-efficient"
      ? "Already near the floor"
      : `${usd(report.annualSavings)} a year`
    : "LLM cost audit";
  const sub = report
    ? report.verdict === "already-efficient"
      ? `Optimised spend ${usd(report.optimisedMonthly)}/mo. No invented savings.`
      : `${usd(report.baselineMonthly)}/mo today to ${usd(report.optimisedMonthly)}/mo optimised`
    : "Priced from official provider rates";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0a0b0d",
          color: "#f2f4f7",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30 }}>
          <div style={{ width: 18, height: 18, background: "#c6f75a", borderRadius: 4 }} />
          <span>TokenTrim</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 28, color: "#a4acba", letterSpacing: 2 }}>POTENTIAL SAVING</div>
          <div style={{ fontSize: 120, fontWeight: 700, color: "#c6f75a", lineHeight: 1 }}>{headline}</div>
          <div style={{ fontSize: 34, color: "#f2f4f7" }}>{sub}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#a4acba" }}>
          <span>LLM cost audit - free - no login</span>
          <span>{report ? `Report ${id}` : "tokentrim"}</span>
        </div>
      </div>
    ),
    size,
  );
}
