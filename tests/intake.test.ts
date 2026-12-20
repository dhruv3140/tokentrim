import { describe, expect, it } from "vitest";
import { deterministicIntake } from "../lib/intake/deterministic";
import { parseIntakeJSON, validateIntakePayload } from "../lib/intake/schema";
import { INTAKE_SYSTEM_PROMPT } from "../lib/intake/llm";
import { DEFAULT_TOKENS } from "../lib/intake/deterministic";
import { MODELS, TASK_TYPES } from "../lib/pricing";
import { MAX_INTAKE_CHARS, extractWorkload } from "../lib/intake";
import type { IntakeProvider } from "../lib/intake/llm";

const EXAMPLE =
  "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.";

const validLine = {
  label: "Support chat",
  provider: "openai",
  modelId: "gpt-6.3-astra",
  requestsPerMonth: 40000,
  inputTokens: 2400,
  outputTokens: 250,
  taskType: "chat",
  quality: "good_enough",
  cacheableShare: 0.6,
  batchShare: 0,
  inferred: ["inputTokens"],
};

function providerReturning(payload: string): IntakeProvider {
  return { name: "test:stub", extract: async () => payload };
}

describe("rule-based intake", () => {
  it("splits the brief's example into two lines with the right volumes", () => {
    const lines = deterministicIntake(EXAMPLE);
    expect(lines.length).toBe(2);
    expect(lines[0].requestsPerMonth).toBe(40000);
    expect(lines[0].taskType).toBe("chat");
    expect(lines[0].cacheableShare).toBeGreaterThan(0);
    // "200k tickets nightly" is a daily job: 200k x 30.
    expect(lines[1].requestsPerMonth).toBe(6_000_000);
    expect(lines[1].taskType).toBe("classification");
    expect(lines[1].batchShare).toBeGreaterThan(0.5);
  });

  it("always produces payloads that pass the same schema the LLM must pass", () => {
    const inputs = [
      EXAMPLE,
      "cheap classification of 5k emails a week",
      "we must stay frontier, agentic coding assistant, 1000 runs per day",
      "",
      "no numbers at all here",
    ];
    for (const input of inputs) {
      const result = validateIntakePayload({ lines: deterministicIntake(input) });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.payload.lines.length).toBeGreaterThan(0);
    }
  });

  it("marks guessed fields as inferred", () => {
    const [line] = deterministicIntake("no numbers at all here");
    expect(line.inferred).toContain("requestsPerMonth");
    expect(line.inferred).toContain("inputTokens");
  });
});

describe("validating model output", () => {
  it("accepts a well formed payload", () => {
    expect(parseIntakeJSON(JSON.stringify({ lines: [validLine] })).ok).toBe(true);
  });

  it("accepts JSON wrapped in a markdown fence", () => {
    const fenced = "```json\n" + JSON.stringify({ lines: [validLine] }) + "\n```";
    expect(parseIntakeJSON(fenced).ok).toBe(true);
  });

  it("rejects prose instead of JSON", () => {
    expect(parseIntakeJSON("Sure! Here are your lines.").ok).toBe(false);
  });

  it("rejects a model that is not in the price book", () => {
    const result = parseIntakeJSON(
      JSON.stringify({ lines: [{ ...validLine, modelId: "gpt-4o-legacy" }] }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("unknown-model");
  });

  it("rejects out-of-range shares and missing fields", () => {
    expect(
      parseIntakeJSON(JSON.stringify({ lines: [{ ...validLine, cacheableShare: 1.4 }] })).ok,
    ).toBe(false);
    const { outputTokens, ...missing } = validLine;
    void outputTokens;
    expect(parseIntakeJSON(JSON.stringify({ lines: [missing] })).ok).toBe(false);
    expect(parseIntakeJSON(JSON.stringify({ lines: [] })).ok).toBe(false);
  });

  it("corrects a provider that disagrees with the model id", () => {
    const result = parseIntakeJSON(
      JSON.stringify({ lines: [{ ...validLine, provider: "anthropic" }] }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.lines[0].provider).toBe("openai");
      expect(result.warnings.length).toBe(1);
    }
  });
});

describe("intake orchestration", () => {
  it("uses the model result when it validates", async () => {
    const outcome = await extractWorkload("support bot", {
      provider: providerReturning(JSON.stringify({ lines: [validLine] })),
    });
    expect(outcome.source).toBe("llm");
    expect(outcome.lines[0].modelId).toBe("gpt-6.3-astra");
  });

  it("falls back to rules when the model returns junk", async () => {
    const outcome = await extractWorkload(EXAMPLE, {
      provider: providerReturning("I think you should use a cheaper model."),
    });
    expect(outcome.source).toBe("rule-based");
    expect(outcome.notice).toMatch(/could not use/i);
    expect(outcome.lines.length).toBe(2);
  });

  it("falls back to rules when the model times out", async () => {
    const slow: IntakeProvider = {
      name: "test:slow",
      extract: (_text, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    };
    const outcome = await extractWorkload(EXAMPLE, { provider: slow, timeoutMs: 10 });
    expect(outcome.source).toBe("rule-based");
    expect(outcome.notice).toMatch(/timed out/i);
  });

  it("skips the model when the daily budget is spent", async () => {
    let called = false;
    const spy: IntakeProvider = {
      name: "test:spy",
      extract: async () => {
        called = true;
        return JSON.stringify({ lines: [validLine] });
      },
    };
    const outcome = await extractWorkload(EXAMPLE, { provider: spy, allowLlm: () => false });
    expect(called).toBe(false);
    expect(outcome.source).toBe("rule-based");
    expect(outcome.notice).toMatch(/budget/i);
  });

  it("works with no provider configured at all", async () => {
    const outcome = await extractWorkload(EXAMPLE, { provider: null });
    expect(outcome.source).toBe("rule-based");
    expect(outcome.notice).toMatch(/switched off/i);
  });

  it("caps the input length before it reaches the model", async () => {
    let seen = "";
    const spy: IntakeProvider = {
      name: "test:spy",
      extract: async (text) => {
        seen = text;
        return JSON.stringify({ lines: [validLine] });
      },
    };
    await extractWorkload("x".repeat(MAX_INTAKE_CHARS + 500), { provider: spy });
    expect(seen.length).toBe(MAX_INTAKE_CHARS);
  });
});

describe("the intake prompt stays honest", () => {
  it("lists every model in the price book", () => {
    for (const model of MODELS) {
      expect(INTAKE_SYSTEM_PROMPT).toContain(model.id);
    }
  });

  it("states every conversion the rule-based parser performs", () => {
    for (const fragment of ["x30", "x4.33", "/12", "lakh", "crore"]) {
      expect(INTAKE_SYSTEM_PROMPT).toContain(fragment);
    }
  });

  it("gives the same token starting points the rules use", () => {
    for (const task of TASK_TYPES) {
      const { input, output } = DEFAULT_TOKENS[task];
      expect(INTAKE_SYSTEM_PROMPT).toContain(`${task} ${input} / ${output}`);
    }
  });

  it("tells the model not to do the arithmetic", () => {
    expect(INTAKE_SYSTEM_PROMPT).toMatch(/Do not calculate prices or savings/i);
  });

  it("treats an empty answer as a valid one, not a broken payload", async () => {
    const empty = parseIntakeJSON(JSON.stringify({ lines: [] }));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toBe("no-lines");
    const outcome = await extractWorkload("hello there", {
      provider: providerReturning(JSON.stringify({ lines: [] })),
    });
    expect(outcome.source).toBe("rule-based");
    expect(outcome.notice).toMatch(/could not find a workload/i);
  });
});

describe("Indian numbering in the rule-based parser", () => {
  it("reads lakh and crore as the user would", () => {
    const lakh = deterministicIntake("2 lakh support chats a month");
    expect(lakh[0].requestsPerMonth).toBe(200000);
    const crore = deterministicIntake("1 crore classification requests a month");
    expect(crore[0].requestsPerMonth).toBe(10000000);
  });
});

describe("period precedence", () => {
  it("lets an explicit month beat a job-timing word", () => {
    const [line] = deterministicIntake("1 crore classification requests a month, nightly");
    expect(line.requestsPerMonth).toBe(10_000_000);
  });

  it("still multiplies a nightly volume that names no month", () => {
    const [line] = deterministicIntake("200k tickets nightly");
    expect(line.requestsPerMonth).toBe(6_000_000);
  });
});
