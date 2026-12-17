# TokenTrim

A free LLM cost audit. You describe a workload in plain English, TokenTrim turns it into structured
lines, and a deterministic engine prices the current setup against cheaper models, prompt caching,
batch pricing, routing and committed capacity. Built for the Meterline assignment.

Live: deployed URL is added here once the Vercel project finishes its first build.

## What it does

1. Plain-English intake (LLM with a JSON schema, or a rule-based parser when no key is configured).
2. A workload form for up to six lines across 17 models from six providers, persisted in localStorage.
3. A deterministic cost engine: downgrade, caching, batch, routing, committed capacity, applied in
   that order so no dollar is counted twice.
4. A results page with headline savings, per-line breakdown, the top three models per line, and a
   lever chart, plus a public share URL with a generated Open Graph image.
5. Lead capture into Postgres with per-IP rate limits, a honeypot field and a hard daily LLM spend cap.

## Quick start

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 31 tests
npm run build
```

No environment variables are required. See `.env.example` for the optional ones.

## Decisions

See ARCHITECTURE.md.
