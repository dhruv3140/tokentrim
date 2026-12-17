# LANDING_COPY

Copy as shipped on the home page (`app/page.tsx`). Word counts in brackets.

## Hero

**Headline:** Cut your LLM bill without cutting quality. [7 words]

**Subheadline:** Describe your workload and see which cheaper models, caching, batch pricing and routing
would do the same job. [17 words]

**Primary CTA:** Audit my LLM spend

**Secondary CTA:** How the maths works

## Social proof block

*Mocked, and labelled as mocked here rather than on the page (a demo has no users yet).*

> "We were quoted a 20% discount on committed capacity and thought that was the win. The audit showed the
> real saving was the classification job we were running on a frontier model." — [mocked] Head of
> Engineering, 30-person SaaS

> "I pasted our support bot description and it told me our nightly tagging job was the expensive line, not
> the chat. I had it backwards for a year." — [mocked] Founder, seed-stage AI startup

> "The caching number was the one I could actually take to my manager: it said our traffic was too sparse
> for a 5-minute cache to pay off, so we stopped chasing it." — [mocked] Staff Engineer, fintech

## FAQ (as shipped)

1. **Is my data stored?** The workload you type is saved so your report link keeps working, and nothing
   else is. Your email is stored separately only if you hand it over after seeing the numbers, and it
   never appears on the public report page.
2. **How accurate is this?** The arithmetic is exact and every price is a published list rate, but your
   token counts are estimates. Each lever runs on a stated assumption: a 5-minute prompt cache, 40% of
   traffic routable, 20% committed-capacity discount. If your real volumes are half of what you entered,
   your savings are roughly half too.
3. **Which prices are you using?** Official list prices from each provider's own pricing page, checked
   2026-12-17. Where a provider publishes no cache read price or no batch rate, that lever is switched off
   rather than guessed.
4. **Why is a cheaper model sometimes not recommended?** Because your quality requirement rules it out.
   Pick "must stay frontier" and we only compare frontier-tier models; pick "cheapest that works" and we
   compare everything that clears the task's floor, which is higher for code and agentic work than for
   classification.
5. **Do I need an account or an API key?** No. No login, no key, no credit card. The plain-English intake
   uses an LLM only if this deployment has a key configured; otherwise a rule-based parser fills the same
   form, and it costs nothing.

## Copy notes

- The headline promises the thing the tool actually does (no quality loss) rather than "save 80% on LLM
  costs", which is the claim every competitor makes and which the report contradicts when the workload is
  already efficient.
- The subheadline names the four levers instead of saying "AI-powered savings", because naming them is
  what makes an engineer trust the number.
- The FAQ answers "how accurate is this" with the assumptions rather than a percentage, because the
  assumptions are the honest answer and they are the thing a technical reader will check.
