# GTM

## The exact target user

**AI platform lead, or the founding engineer who owns the LLM bill, at a Series A-B company with 20-200
engineers, at least one LLM feature in production, and no dedicated FinOps person.** They own the model
choice, they signed the API contract, and they are who a CFO emails when the bill doubles. Secondary
titles: Head of Engineering at a 10-40 person seed-stage AI company, and Staff Engineer on a platform team
where the LLM line is unaudited.

What they have in common: more than $2k a month of LLM spend, at least two workloads with different
quality needs, and no time to work out which could run on a cheaper model.

## The moment they need this

Three moments, in order of how often they happen:

1. **The bill review.** The invoice went from $4k to $11k because a feature shipped and someone asks "is
   this right?". They search "why is my OpenAI bill so high" or "llm api cost calculator".
2. **A price change.** A provider cuts or raises prices (Gemini 3.8 Flash doubles on 1 January 2027, for
   example) and their entire cost model is stale overnight. They search "gemini price increase 2027".
3. **A funding or diligence event.** A board deck needs an infrastructure cost line, or a new CTO asks
   what margin looks like per customer.

Nobody wakes up wanting "an LLM cost optimizer". They want an answer to a bill they cannot explain,
which is why the headline is about the bill.

## Where they spend time online

- **Hacker News**, specifically "Show HN" and threads titled "Ask HN: how do you control LLM costs?".
- **r/LocalLLaMA** (self-hosters, model-price literate) and **r/ExperiencedDevs** (the "our API bill is
  out of control" posts).
- **Latent Space Discord** and **AI Engineer** community Slacks, where the model-choice arguments happen
  with real numbers attached.
- **X lists**: AI infra people (the "model routing" and "inference cost" cluster), plus anyone who posts a
  token-cost table.
- **Newsletters**: TLDR AI, Ben's Bites, Import AI, Latent Space, for the "we audited our own stack"
  pitch rather than sponsorship.

## First 100 users in 30 days, no paid budget

Week 1: **audit five public stacks and publish the numbers.** Take five open-source AI products whose
docs describe their models and volumes (a support bot, a coding assistant, a RAG app, an agent framework,
a summarisation tool), run them through TokenTrim, and post the best one to HN as "I audited five
open-source AI products' LLM spend from their own docs". The report links are the demo; nobody has to sign
up to check the numbers.

Week 2: **answer the questions that already exist.** Search HN, r/LocalLLaMA and the AI Engineer Slack for
"LLM cost", "token cost", "model routing" threads from the last 90 days. Answer the actual question first,
then link a report that matches their stack. Twenty good answers beat one launch.

Week 3: **the three conversations, turned into content.** The three people from
CUSTOMER_CONVERSATIONS.md each get a written version of their audit with their permission, and one gets
asked to share it. A referral from a peer who saved money is the only social proof this audience
believes.

Week 4: **the honest "you are already efficient" post.** Publish the share of audits that found less than
$50/month. Counter-intuitive marketing, and exactly what makes the high-savings reports credible.

Target: 1,200 visitors, 350 reports, 70 emails, 8 calls.

## One channel only Meterline could use

**Its own committed-capacity book.** Meterline sells committed capacity and runs the routing gateway, so
it knows which prospects are under-using their commitment and which route everything to one model. That is
a list of exactly the teams this tool is for, with a true opening line: "your committed capacity is at 40%
utilisation, here is the audit of what you still pay list price for". No competitor can buy that list.

## What good week-1 numbers look like

- 300+ visitors from one HN thread that survives the front page for four hours.
- 100+ reports created: a third of visitors finish the form.
- 20% of reports over $1,000/month of savings. Under 10% means the audience is wrong or the form is
  scaring people off.
- 25 emails, 3 calls booked.
- One unsolicited "this found $X for us" reply. That is the number that predicts the rest.
