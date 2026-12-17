import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TokenTrim — cut your LLM bill without cutting quality";

export default function Image() {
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
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.05, maxWidth: 900 }}>
            Cut your LLM bill without cutting quality.
          </div>
          <div style={{ fontSize: 34, color: "#a4acba", maxWidth: 900 }}>
            Downgrades, caching, batch and routing priced from official provider rates. Free, no login.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#a4acba" }}>
          tokentrim - prices checked 17 Dec 2026
        </div>
      </div>
    ),
    size,
  );
}
