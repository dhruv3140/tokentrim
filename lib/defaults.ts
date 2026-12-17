import type { WorkloadLine } from "./engine";

export function emptyLine(id: string): WorkloadLine {
  return {
    id,
    label: "New workload line",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 10_000,
    inputTokens: 900,
    outputTokens: 250,
    taskType: "chat",
    quality: "good_enough",
    cacheableShare: 0,
    batchShare: 0,
  };
}

/** The example from the brief, filled in, so a visitor can see the tool work in one click. */
export function exampleLines(): WorkloadLine[] {
  return [
    {
      id: "support-bot",
      label: "Support bot",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 40_000,
      inputTokens: 2_400,
      outputTokens: 250,
      taskType: "chat",
      quality: "good_enough",
      cacheableShare: 0.6,
      batchShare: 0,
    },
    {
      id: "ticket-tagging",
      label: "Nightly ticket tagging",
      modelId: "gpt-6.2-sol",
      requestsPerMonth: 6_000_000,
      inputTokens: 700,
      outputTokens: 25,
      taskType: "classification",
      quality: "cheapest",
      cacheableShare: 0.2,
      batchShare: 0.9,
    },
  ];
}
