# Social Timeline Collector Design

## Summary

Build a local-first information system that periodically collects public posts from selected Weibo and X accounts, stores the full captured content, and presents everything in one chronological timeline. The first version runs on the user's computer as a single-user web app. Its collection layer is intentionally replaceable so the same product can later move from best-effort public scraping to official APIs, third-party data services, or authenticated collection.

## Goals

- Track a configured list of Weibo and X accounts.
- Run collection on a schedule, with support for interval-based checks and fixed daily times.
- Store posts with as much content as the collector can obtain: text, original URL, media URLs, quoted/reposted references, publish time, collection time, and raw metadata.
- Deduplicate records across repeated checks and update an existing record if a later collection fills in more detail.
- Show a unified timeline sorted by original publish time, with platform, account, search, and date filtering.
- Keep long posts readable in the list while preserving the complete captured content in a detail view.
- Support export to HTML and Markdown.

## Non-Goals For Version 1

- Multi-user accounts or permissions.
- Server deployment and 24-hour operations.
- Alerts, notifications, summaries, tags, or favorites.
- Guaranteed historical backfill beyond what each source exposes during collection.
- Authenticated or private-content collection.
- Circumventing platform access controls, rate limits, or privacy boundaries.

## Architecture

Version 1 is a local web app with a background worker in the same project.

Recommended stack:

- TypeScript for shared types across the UI, API, scheduler, and collector adapters.
- React with Vite for the local web UI.
- Node.js API server for timeline queries, account configuration, manual updates, and exports.
- SQLite for local persistence.
- A simple in-process scheduler for version 1, with a clean boundary so it can later move to a server process or cron-style runner.

The system has six main units:

1. **Account configuration** stores platform, account handle or ID, display name, enabled state, and collection schedule.
2. **Scheduler** decides when each account is due for collection and can also run a manual "update now" action.
3. **Collector adapters** implement platform-specific fetching behind a shared interface. Weibo and X each get an adapter. The first live implementation uses the most practical public-content method available, but callers do not depend on that implementation detail.
4. **Normalizer** converts platform-specific responses into a shared post shape.
5. **SQLite storage** persists accounts, collection runs, posts, post revisions or raw payloads, and media references.
6. **Web UI and export layer** reads from storage and renders the timeline, detail view, filters, manual update controls, run status, and exports.

This boundary keeps the risky and changeable part of the system, source collection, isolated from the durable parts: storage, chronology, UI, and exports.

## Data Flow

1. The scheduler finds due accounts.
2. For each due account, it creates a collection run and calls the matching collector adapter.
3. The adapter returns raw source items and source metadata.
4. The normalizer converts each source item into a canonical post.
5. Storage upserts posts by a stable source key, usually platform plus source post ID or canonical original URL.
6. The UI reads posts ordered by `published_at desc` by default so the newest updates are visible first. Users can switch to oldest-first chronological order when reviewing a period of history.
7. Exports use the same filtered dataset as the visible timeline.

## Data Model

SQLite tables:

- `accounts`: `id`, `platform`, `source_id`, `handle`, `display_name`, `enabled`, `schedule_type`, `schedule_value`, `created_at`, `updated_at`.
- `collection_runs`: `id`, `account_id`, `started_at`, `finished_at`, `status`, `items_seen`, `items_inserted`, `items_updated`, `error_message`.
- `posts`: `id`, `platform`, `account_id`, `source_post_id`, `canonical_url`, `published_at`, `collected_at`, `author_name`, `author_handle`, `text`, `content_format`, `quote_text`, `quote_url`, `repost_url`, `raw_json`, `created_at`, `updated_at`.
- `post_media`: `id`, `post_id`, `media_type`, `url`, `preview_url`, `alt_text`, `sort_order`.

The unique key for `posts` prefers `(platform, source_post_id)` when available and falls back to `(platform, canonical_url)`.

## Scheduling

The first version supports two schedule modes:

- Interval mode: collect every N minutes.
- Fixed-time mode: collect at configured daily times, such as `09:00,12:00,18:00,23:00`.

The default interval schedule is every 30 minutes. The default fixed-time schedule is `09:00,12:00,18:00,23:00` in the local timezone.

The scheduler also supports a manual run from the UI. Manual runs reuse the same collection and storage path as scheduled runs.

## Collector Interface

Collectors expose a common contract:

```ts
type CollectRequest = {
  account: AccountConfig;
  since?: Date;
  limit?: number;
};

type CollectedItem = {
  sourceId?: string;
  canonicalUrl?: string;
  publishedAt?: Date;
  authorName?: string;
  authorHandle?: string;
  text: string;
  media: Array<CollectedMedia>;
  quote?: CollectedQuote;
  raw: unknown;
};

interface CollectorAdapter {
  platform: "weibo" | "x";
  collect(request: CollectRequest): Promise<CollectedItem[]>;
}
```

Each adapter is responsible for source-specific fetching and parsing. It returns the fullest data it can obtain without forcing the rest of the app to know how it was collected.

## Timeline UI

The main screen is the actual working timeline, not a landing page.

Expected controls:

- Platform filter: all, Weibo, X.
- Account filter with enabled accounts.
- Search field for text, account names, handles, and URLs.
- Date range filter.
- Sort toggle for newest-first and oldest-first.
- Manual update button.
- Export button.
- Status area showing last run time and recent errors.

Post cards show platform, account, publish time, collection time, text, media/link indicators, and actions for expand and detail. Short posts display fully in the list. Long posts display enough text to preserve context and then collapse, with the full captured content available in detail.

## Detail View

The detail view shows:

- Full captured text.
- Original source URL.
- Publish time and collection time.
- Account metadata.
- Media URLs and previews when available.
- Quoted or reposted source context when available.
- Raw metadata section for debugging and future parser improvements.

## Export

Exports use the current filter and sort state. Version 1 supports:

- HTML export for readable archived timelines.
- Markdown export for notes and document workflows.

Each exported item includes platform, account, publish time, original URL, full captured text, and media links.

## Error Handling And Observability

Collection failures are recorded in `collection_runs` and shown in the UI without stopping other accounts from updating. The system distinguishes:

- Source unavailable.
- Rate limited or blocked.
- Parse failure.
- Empty result.
- Storage failure.

The UI shows the latest successful collection time per account and the latest error, if any.

## Privacy And Compliance Boundaries

Version 1 collects public content only. It does not attempt to bypass access controls, collect private content, or hide automation from platforms. Future authenticated collection is a separate design with explicit credential storage, consent, rate limiting, and failure handling.

## Testing Strategy

- Unit tests for schedule calculation.
- Unit tests for normalizing sample Weibo and X payloads into canonical posts.
- Storage tests for post upsert, media persistence, and deduplication.
- Export tests for HTML and Markdown completeness.
- UI tests for filtering, sorting, expanding long posts, and manual update state.
- Integration tests with fixture collectors so timeline behavior does not depend on live platforms.

## First Implementation Milestone

The first build uses fixture collectors before live source collection. This proves the scheduler, storage, UI, detail view, and export path end to end. After that, add Weibo and X live collectors behind the same adapter interface. The live collector implementation can begin with a best-effort public method and later switch to official APIs or third-party data services without changing storage or UI behavior.
