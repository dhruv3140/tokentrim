# RETRO

## 1. The hardest bug you hit, and how you found it

The rule-based intake was returning four requests a month for a workload that had forty thousand, and it
was doing it silently, which is the worst kind of wrong for a tool whose entire output is a dollar figure.

I found it with a test, not by reading the code. The test asserted that the brief's own example ("we run a
support bot on GPT-4-class models, about 40k chats a month") parsed to 40,000 requests, and it failed with
`expected 4 to be 40000`. My first suspicion was the multiplier: `k` should become a thousand. The
multiplier was fine. The next suspicion was the noun matching, so I logged every number the parser
considered. There were two: the `4` inside `GPT-4-class` and the `40` in `40k`. The parser took the first
number that had a workload noun within sixty characters, and "models" was close enough to `GPT-4` to
qualify. So a model name was being read as a request count.

What worked: scoring candidates instead of taking the first match. Every number now has to be adjacent to
a workload noun (chats, tickets, requests...), and the candidate with the shortest distance to that noun
wins, so `40k chats` beats `4-class models`. I also skip any number preceded by a hyphen or a dot, which
kills version strings like `v3` and `GPT-4` outright. The regression test covers both the correct total
and the nightly-job conversion, and it is one of the tests I would keep if I could keep only three.

The lesson I wrote into BUILD_LOG: for a tool that prints money, a parser bug is not a cosmetic bug. The
same class of bug in the LLM path is caught by schema validation, but the rule-based path had no such
guard, which is why the fallback now validates against the identical schema before it is allowed to
return anything.

## 2. A decision you reversed during the week, and what changed your mind

I originally picked the recommended model by its raw list-price cost: cheapest per request among the models
that clear the quality bar, then apply caching and batch on top. That is the obvious reading of "model
downgrade", and it is wrong often enough to matter.

What changed my mind was a test that refused to behave. I wrote a case expecting a caching saving and got
zero, because the cheapest raw model (Qwen3.8 Flash at $0.15/$0.47) publishes no cache read price, while a
model 30% more expensive at list price would have been cheaper once its cache read rate applied to a 60%
repeated prefix. The engine was faithfully recommending the model with the worst total cost.

So the selection now minimises the *optimised* cost, with caching and batch already applied, while keeping
the downgrade lever non-negative by only considering models whose list cost already beats what the user
pays today. The order of levers did not change, and the property test that proves the levers sum to the
total still passes, because each lever is still measured against the running total.

The second reversal was smaller but related: I had the intake prompt ask the model to estimate token
counts with a short rationale. It made the output longer, the estimates were no better, and it doubled the
bill for each call. Removing it made the form do the job it should have been doing: the fields the model
guessed are marked, and the user corrects them in five seconds.

## 3. How your intake prompt evolved

The first version asked for JSON in prose: "return a JSON array of lines with these fields". The input
that broke it was a real shape of request, not an edge case: *"We use Claude 3.5 Sonnet for about 50k
support messages a month and a cheaper model for tagging."* The model returned
`claude-3-5-sonnet-20241022`, an id from a generation that is not in the catalogue. The schema rejected
the whole payload, the fallback ran, and the user got rule-based lines instead of the good ones, with no
explanation beyond a generic notice.

Three changes fixed it. First, the allowed model ids are injected into the system prompt at build time
from `lib/pricing.ts`, so the model is choosing from a list rather than recalling one. Second, the prompt
now says what to do when the user names a model that is not in the list: pick the closest current model
from the same provider and add `modelId` to that line's `inferred` array, so the substitution is visible
on the form instead of silent. Third, the provider's structured-output mode replaced "please return
valid JSON", because roughly one in five free-form responses had prose or a trailing comma around the
object.

The second input that broke an early version was *"we must stay frontier"* buried in a sentence. The
model filled `quality: good_enough` because the sentence did not look like a form field. Adding an
explicit mapping in the prompt ("must stay frontier" -> frontier, "cheapest that works" -> cheapest,
"good enough is fine" -> good_enough) and one worked example fixed it. The rule-based parser has the same
mapping in `QUALITY_HINTS`, so the two paths agree on the most expensive mistake a user can make.

## 4. How you used AI coding tools

Straight answer: an AI agent wrote most of the code in this repo, working from this brief under my
direction. It is Instinct, the assistant I use daily. I set the scope and the constraints (six providers,
the lever order, no invented prices, no invented customer conversations), reviewed the decisions that
matter, and it produced the implementation, the tests and the docs. Where it disagreed with me, the
argument is in the commit history, not hidden. This RETRO is the disclosure the brief asks for: the
codebase was not hand-typed by me line by line, and pretending otherwise would be the one thing this
assignment explicitly says it can detect.

What I did not trust it with: the customer conversations (they have to be real people, so I am doing those
myself), the price check (every number was re-read from the provider's page today and is dated in
PRICING_SOURCES.md), and the final submission.

One time it was wrong and the tests caught it: the agent wrote a test asserting that a "must stay
frontier" workload would not be downgraded at all. The engine downgraded GPT-6.3 Astra to Mistral Large 4,
and the test failed. The agent's first instinct was to call the engine wrong. It was the test that was
wrong: both models are frontier tier, so a cheaper frontier model is exactly the recommendation the user
asked for. The fix was to the test, plus a new test that pins the behaviour on purpose ("still finds a
cheaper model inside the frontier tier") so the next reader does not "fix" it back.

A second, smaller miss: the first push failed because a classic personal access token without `workflow`
scope cannot create a file under `.github/workflows/`. That is a real, boring failure mode that a human
who has pushed CI once would have known, and it cost ten minutes of reading an error message carefully.

## 5. Self-rating

- **Discipline: 6.** The work is spread over the window and every entry here is honest, but I started the
  build late relative to the brief's "start early" test, and the deployment was still red at the end of
  day two.
- **Code quality: 7.** Typed, tested, one schema shared by three callers, and a pure engine with no I/O.
  It is not 9 because the store layer has two implementations and only the in-memory one is tested.
- **Design sense: 8.** The results page is the thing people screenshot, and it reads well: three headline
  numbers, one line per workload, one chart, no decoration. The form is dense but honest about what it
  inferred.
- **Problem-solving: 7.** The lever-order model and the no-double-count invariant are the right shape for
  this problem, and the sparse-traffic caching insight is real. Points off for the deploy, which is
  unfinished.
- **Product thinking: 8.** The tool refuses to invent savings, says when a lever does not apply to your
  traffic, and turns the "already efficient" case into a different offer instead of a fake number. That is
  the difference between a lead magnet and a spam form.
