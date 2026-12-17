# UNIT_ECONOMICS

All numbers are USD, and every assumption is stated so you can change one and re-run the arithmetic.

## What a converted customer is worth

Meterline sells committed-use capacity at a discount and routes requests through a gateway. The customer
buys a committed spend; Meterline's revenue is the spread between what it commits to buy and what it
charges, plus a routing fee on traffic it manages.

- Assumed average committed contract: **$30,000/month** ($360k/year) of customer LLM spend.
- Assumed Meterline gross margin: **18%** (resellers of committed capacity earn 10-25%; mid-range here,
  including the routing fee).
- **Gross profit per customer: $5,400/month, $64,800/year.**
- Assumed average contract life: 24 months, so **lifetime gross profit ≈ $129,600**.

That is the number the funnel has to beat. Even at half the margin ($32,400/year) the maths works.

## CAC per channel in the GTM plan

| Channel | Cash cost per month | Customers/month (est.) | CAC |
| --- | --- | --- | --- |
| HN / Reddit / Slack answers (time only) | $0 | 0.5 | ~$0 cash, ~10 hours of founder time |
| Content: five public audits + one honest post | $0 | 1.0 | $0 cash |
| Newsletter sponsorship (TLDR AI class) | $1,500 | 0.4 | $3,750 |
| Committed-capacity book (warm outbound, 40 emails/week) | $0 cash, 6 hours/week | 1.5 | ~$0 cash |
| Sales-assisted call + audit follow-up | ~$150 of AE time per call | — | $1,000-1,500 per close at 12% |

Blended target: **CAC under $2,000**, against $64,800 of first-year gross profit. Payback is inside the
first month of a signed contract.

## Conversion rates this needs to be profitable

Funnel per 1,000 reports:

| Step | Rate | Volume |
| --- | --- | --- |
| Report created | — | 1,000 |
| Email captured | 22% | 220 |
| Call booked (from email + the high-savings CTA) | 6% of emails | 13 |
| Call to paying customer | 15% | 2.0 |
| Gross profit per year | | **$129,600** |

At $0 cash acquisition (content and community channels) that is a 2-customer-per-1,000-reports business.
Even at a $3,000 blended cost per 1,000 reports, CAC is $1,500 and the first-year return is 43x.

The sensitivity that matters: if email capture falls to 10% and call-to-close to 8%, you need 6,250
reports per 2 customers, which is where the tool stops being cheap. The two metrics to defend are email
capture on high-savings reports and the high-savings share itself.

## What would have to be true for $1M ARR in 18 months

Define ARR as Meterline's own revenue (gross profit on committed spend), not the customer's LLM bill.

- $1M ARR at $64,800 of annual gross profit per customer = **15.4 customers**.
- Over 18 months that is **0.86 customers/month**.
- At a 15% call-to-close rate: **5.7 calls/month**.
- At a 6% email-to-call rate: **95 emails/month**.
- At a 22% report-to-email rate: **430 reports/month, about 14 a day**.

So $1M ARR needs roughly fourteen audits a day and six sales calls a month. That is a small content and
community operation plus one AE, not a paid-acquisition business.

Three things have to be true for it to hold:

1. **The savings have to be real and large enough to justify a contract.** At $30k/month of spend, the
   audit has to show more than the 20% discount alone, or the customer can get the same deal from any
   reseller. The routing and caching levers are what make the report worth reading.
2. **The tool has to reach teams before they sign a multi-year commitment**, because a committed contract
   is hard to unwind. That is why the "price change" and "bill review" moments matter more than a launch.
3. **Conversion has to survive the free-tool audience.** A free audit attracts people with $200/month of
   spend, who will never buy committed capacity. The $1,000/month savings threshold is doing the
   qualifying; if the high-savings share drops below 10%, the funnel maths above collapses and the tool is
   a brand exercise rather than a pipeline.

Downside case: 5 customers in 18 months is $324k of ARR, still many times the cost of building and
running the tool (one engineer-month plus a Vercel and Neon bill under $100/month).
