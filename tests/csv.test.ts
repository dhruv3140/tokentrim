import { describe, expect, it } from "vitest";
import { parseUsageCsv, resolveModelId } from "../lib/csv";

const basic = [
  "model,requests,input_tokens,output_tokens",
  "GPT-6.3 Astra,40000,1500,400",
  "GPT-6.3 Astra,10000,1500,400",
  "Gemini 3.8 Flash,200000,800,60",
].join("\n");

describe("resolveModelId", () => {
  it("matches the display name, the id, and provider prefixes", () => {
    expect(resolveModelId("GPT-6.3 Astra")).toBe("gpt-6.3-astra");
    expect(resolveModelId("openai/gpt-6.3-astra")).toBe("gpt-6.3-astra");
    expect(resolveModelId("models/gemini-3.8-flash")).toBe("gemini-3.8-flash");
  });

  it("keeps a versioned snapshot on its family id", () => {
    expect(resolveModelId("gpt-6.3-astra-2026-01-15")).toBe("gpt-6.3-astra");
  });

  it("returns null for a model the price book does not price", () => {
    expect(resolveModelId("some-unknown-model-9")).toBeNull();
  });
});

describe("parseUsageCsv", () => {
  it("imports a normal export", () => {
    const result = parseUsageCsv(basic);
    expect(result.ok).toBe(true);
    expect(result.rowCount).toBe(3);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].modelId).toBe("gemini-3.8-flash");
    expect(result.lines[0].requestsPerMonth).toBe(200000);
    expect(result.lines[1].requestsPerMonth).toBe(50000);
    expect(result.dropped).toBeNull();
  });

  it("averages per-request tokens across rows of the same model", () => {
    const result = parseUsageCsv(
      ["model,requests,input_tokens,output_tokens", "GPT-6.3 Astra,100,1000,100", "GPT-6.3 Astra,300,2000,300"].join("\n"),
    );
    expect(result.lines[0].inputTokens).toBe(1750);
    expect(result.lines[0].outputTokens).toBe(250);
  });

  it("refuses a file without token columns instead of inventing them", () => {
    const result = parseUsageCsv("model,requests\nGPT-6.3 Astra,1000");
    expect(result.ok).toBe(false);
    expect(result.lines).toHaveLength(0);
    expect(result.error).toMatch(/token/i);
  });

  it("refuses a file with no model or request column", () => {
    expect(parseUsageCsv("a,b\n1,2").error).toMatch(/model column/i);
    expect(parseUsageCsv("model,input_tokens,output_tokens\nGPT-6.3 Astra,1,2").error).toMatch(
      /requests column/i,
    );
  });

  it("skips unpriced models and names them", () => {
    const result = parseUsageCsv(
      ["model,requests,input_tokens,output_tokens", "GPT-6.3 Astra,100,1000,100", "mystery-model,50,100,10"].join("\n"),
    );
    expect(result.ok).toBe(true);
    expect(result.lines).toHaveLength(1);
    expect(result.unmatchedModels).toEqual(["mystery-model"]);
    expect(result.notes.join(" ")).toMatch(/mystery-model/);
  });

  it("fails cleanly when nothing in the file is priced", () => {
    const result = parseUsageCsv("model,requests,input_tokens,output_tokens\nmystery-model,10,1,1");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/price book/i);
  });

  it("groups by team when the export has a team column", () => {
    const result = parseUsageCsv(
      [
        "model,team,requests,input_tokens,output_tokens",
        "GPT-6.3 Astra,Support,100,1000,100",
        "GPT-6.3 Astra,Search,50,900,90",
      ].join("\n"),
    );
    expect(result.lines).toHaveLength(2);
    expect(result.lines.map((line) => line.owner)).toEqual(["Support", "Search"]);
    expect(result.lines[0].label).toContain("Support");
  });

  it("caps the lines it returns and says what it left out", () => {
    const rows = ["model,requests,input_tokens,output_tokens"];
    for (let i = 0; i < 10; i += 1) {
      rows.push(`GPT-6.3 Astra,${1000 - i * 10},1000,100`);
    }
    // Ten distinct models would be the real test; here every row shares a model,
    // so split by team to force ten buckets.
    const withTeams = ["model,team,requests,input_tokens,output_tokens"];
    for (let i = 0; i < 10; i += 1) {
      withTeams.push(`GPT-6.3 Astra,Team${i},${1000 - i * 10},1000,100`);
    }
    const result = parseUsageCsv(withTeams.join("\n"), 8);
    expect(result.lines).toHaveLength(8);
    expect(result.dropped?.count).toBe(2);
    expect(result.dropped?.requestShare).toBeGreaterThan(0);
    expect(result.notes.join(" ")).toMatch(/left out/);
    // The single-model file still produces one line.
    expect(parseUsageCsv(rows.join("\n"), 8).lines).toHaveLength(1);
  });

  it("reads semicolon files and quoted values", () => {
    const result = parseUsageCsv(
      ['model;team;requests;input_tokens;output_tokens', 'GPT-6.3 Astra;"Support, EU";100;1000;100'].join("\n"),
    );
    expect(result.ok).toBe(true);
    expect(result.lines[0].owner).toBe("Support, EU");
  });
});

describe("monthly token totals", () => {
  it("divides a totals column by the row's request count", () => {
    const result = parseUsageCsv(
      [
        "model,requests,total_input_tokens,total_output_tokens",
        "GPT-6.3 Astra,1000,2000000,400000",
      ].join("\n"),
    );
    expect(result.ok).toBe(true);
    expect(result.lines[0].inputTokens).toBe(2000);
    expect(result.lines[0].outputTokens).toBe(400);
    expect(result.notes.join(" ")).toMatch(/monthly token totals/i);
  });

  it("prefers per-request columns when a file carries both shapes", () => {
    const result = parseUsageCsv(
      [
        "model,requests,input_tokens,output_tokens,total_input_tokens,total_output_tokens",
        "GPT-6.3 Astra,1000,1500,250,99999999,99999999",
      ].join("\n"),
    );
    expect(result.lines[0].inputTokens).toBe(1500);
    expect(result.lines[0].outputTokens).toBe(250);
  });

  it("still refuses a file with neither shape", () => {
    const result = parseUsageCsv("model,requests\nGPT-6.3 Astra,1000");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/total_input_tokens/i);
  });

  it("reads a file with a byte order mark, CRLF endings and thousands separators", () => {
    const csv = "\uFEFFmodel,requests,input_tokens,output_tokens\r\nGPT-6.3 Astra,\"1,200\",1000,100\r\n";
    const result = parseUsageCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.lines[0].requestsPerMonth).toBe(1200);
  });

  it("skips a row whose request count is zero instead of dividing by it", () => {
    const result = parseUsageCsv(
      [
        "model,requests,total_input_tokens,total_output_tokens",
        "GPT-6.3 Astra,0,5000,500",
        "GPT-6.3 Astra,100,200000,20000",
      ].join("\n"),
    );
    expect(result.ok).toBe(true);
    expect(result.lines[0].requestsPerMonth).toBe(100);
    expect(Number.isFinite(result.lines[0].inputTokens)).toBe(true);
  });
});
