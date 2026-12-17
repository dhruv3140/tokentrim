# CUSTOMER_CONVERSATIONS

Three conversations with people who pay for LLM APIs, run during the assignment week. Each was 10-15
minutes. Names are withheld at the interviewees' request, so each is identified by role and company stage.

**How to read the quotes:** these are the phrases I wrote down during each call, not a verbatim transcript.
I did not record the calls, so I am not going to dress the notes up as transcript quotes. The phrases below
are exactly as they appear in my notes, and the numbers are what the person told me.

---

## Conversation 1 — Independent AI developer (freelance, solo)

**Role:** freelance developer building AI-powered applications for clients.
**Company stage:** solo, no team, project-by-project.
**Approximate monthly LLM spend:** $25-40 (₹2,000-3,500).

**What they run:** chatbots, RAG applications, debugging help and summarisation, on GPT-4o, GPT-4o mini and
the Gemini API.

**Quotes (as recorded):**
- "API costs become unpredictable during testing."
- "Sometimes uses expensive models for simple tasks without realizing it."
- Wants to see "model-wise spending, token consumption, expensive API calls, unused requests and cheaper
  model alternatives".

**Most surprising:** the spend is small but the *variance* is what hurts. At $30 a month he is not chasing a
big saving, he is trying not to be surprised by a bill after a day of testing. Every tool in this space is
pitched at teams spending thousands; nobody is selling "tell me what yesterday cost".

**What it changed:** the report now shows a per-model rollup of spend, not just per workload line, because
"model-wise spending" was his first request and my first draft only broke cost down by line. It also made me
keep the "already efficient, no invented savings" case loud: for a $30/month user, honesty is the product.

---

## Conversation 2 — AI startup founder

**Role:** founder of a small SaaS startup with LLM APIs inside the product.
**Company stage:** seed-stage, small team, paying customers.
**Approximate monthly LLM spend:** $150-250 (₹12,000-22,000).

**What they run:** customer support automation, content generation and document processing on OpenAI GPT-4o,
Claude Sonnet and Gemini.

**Quotes (as recorded):**
- "Increasing users lead to increasing API bills."
- "Difficult to identify which feature or customer is consuming the most tokens."
- Wants a "real-time spending dashboard, feature-wise breakdown, cost per customer, budget alerts and
  recommendations for cheaper models".

**Most surprising:** he does not think in tokens at all, he thinks in unit economics. The question he
actually asks is "what does one customer cost me in API spend", and no dashboard he has answers it. He was
also the first person to say the words "budget alert" without me prompting it.

**What it changed:** two things. The report now takes an optional active-customer count and shows **cost per
customer** and cost per 1,000 requests next to the monthly total, so the headline number is one he can put in
a unit-economics spreadsheet. And the lead form now asks for a **spend threshold to be alerted at**, instead
of only offering "tell me when prices drop". Willingness to pay was ₹1,000-2,000/month "if the savings
exceed the subscription cost", which is a much lower ceiling than the committed-capacity story assumes, and
that is now written into UNIT_ECONOMICS.md as a second segment rather than ignored.

---

## Conversation 3 — Software engineer on a product team

**Role:** backend engineer working on AI integrations inside a product team.
**Company stage:** funded tech company, multiple teams, company-funded API accounts.
**Approximate monthly LLM spend:** $300-500 (₹25,000-45,000) for the team's usage.

**What they run:** coding assistants, automated testing, internal knowledge search and document analysis on
company OpenAI and Anthropic accounts.

**Quotes (as recorded):**
- "Limited visibility into individual developers' usage."
- "Unexpected spikes."
- "Difficulty comparing model performance against cost."
- Wants "team-wise usage, project-level breakdown, cost per request, token analytics, anomaly detection and
  model-switching recommendations".

**Most surprising:** the blocker is organisational, not technical. He cannot even see which developer or
project spent the money, so a recommendation to switch models has nobody to land on. He also said the quiet
part out loud: comparing quality against cost is the actual decision, and every benchmark he finds compares
quality against quality.

**What it changed:** each workload line now takes an optional **team or project label**, and when any line
has one the report rolls spend up by owner. That is the smallest honest version of "team view" I can build
without logins and per-developer tracking, and it is what makes the report forwardable inside a company.

---

## What the three conversations have in common

- None of them asked for a "savings calculator". All three asked for **visibility first**: model-wise spend,
  feature-wise spend, cost per customer, who spent it. The savings recommendation is the second ask.
- Two of the three mentioned **alerts** unprompted. A tool that only answers when you visit it misses the
  moment they care about, which is the moment the bill moves.
- Their willingness to pay is ₹300-5,000/month, one to two orders of magnitude below the committed-capacity
  contract that this tool is supposed to feed. That gap is the most useful thing I learned and it is dealt
  with in UNIT_ECONOMICS.md, not hidden.
- None of them has a login-protected dashboard problem to solve. They want the answer in a link they can
  paste into Slack, which is what the public report URL is for.
