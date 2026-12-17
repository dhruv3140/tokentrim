# METRICS

## North Star

**High-savings reports per week** — reports showing more than $1,000/month of savings. Not visits, not
reports, not signups. This tool exists to put a qualified, quantified workload in front of a salesperson,
and a report under $1,000 is a visitor who will never buy committed capacity. One number that is both the
product's success and the pipeline's input.

A report is not a repeat-use event: most teams audit their stack two or three times a year, around a bill
review or a price change. That is why daily active users is the wrong metric here, and why the North Star
is a weekly count of a completed outcome rather than a session metric.

## Three input metrics

1. **Report completion rate** (reports created / form starts). The form is the whole product; if people
   abandon it, nothing downstream exists. Target 30%+.
2. **High-savings share** (reports over $1,000 / all reports). Tells you whether the audience matches the
   product. Below 10% means the traffic is too small to sell to, or the quality questions are scaring
   people into "must stay frontier" answers that block every downgrade.
3. **Email capture on high-savings reports.** The single handoff from a free tool to a conversation.
   Target 25%+. If this is high but calls are low, the offer is wrong; if it is low, the report is not
   convincing enough to save.

## What I would instrument first

- `report_created` with: savings band ($0-50, $50-1k, $1k-10k, $10k+), number of lines, task types, and
  whether any lever was disabled for lack of a published price. The last field is the one that tells me
  whether the price catalogue is limiting the product.
- `intake_run` with: path taken (llm or rule-based), reason for fallback, and latency. Fallback rate is a
  proxy for how good the AI path actually is in production.
- `lead_captured` with intent (report, price alerts, call) and savings band, so I can see which offer
  converts which band.
- `call_booked`, joined back to the report. This is the only metric that predicts revenue and the only one
  that needs a CRM, not just analytics.

Deliberately not instrumented: page views, scroll depth, session duration. They would add noise to a tool
people use for ninety seconds.

## The number that would make me change direction

**If fewer than 10% of reports are high-savings after 500 reports**, the tool is aimed at the wrong
audience or the form is filtering out the right one. The response would not be more marketing; it would be
a different entry point: an upload-your-invoice path (the usage CSV from the OpenAI or Anthropic console)
that removes the token-counting step entirely, because guessing token counts is the main reason a real
$20k/month workload produces a timid report.

The second tripwire: **if email capture on high-savings reports is under 10%**, the report is not
trustworthy enough to save, and the fix is product (show the arithmetic, show the per-line table earlier)
rather than a louder CTA.
