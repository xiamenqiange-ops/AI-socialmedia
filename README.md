# Social Timeline Collector

Local-first prototype for collecting selected public Weibo/X-style account updates into a chronological timeline.

## Current Milestone

This version uses fixture collectors to prove the product path:

- account configuration
- scheduled and manual collection
- SQLite persistence and dedupe
- timeline filters
- detail view with full captured text
- HTML and Markdown export

Live Weibo/X collection is intentionally behind the collector adapter interface and requires a separate data-source decision.

## Run Locally

```bash
npm install
npm run dev
```

Open the Vite URL shown in the terminal, usually `http://127.0.0.1:5173`.

The API runs at `http://127.0.0.1:4174`.

## Verify

```bash
npm test
npm run typecheck
npm run build
```
