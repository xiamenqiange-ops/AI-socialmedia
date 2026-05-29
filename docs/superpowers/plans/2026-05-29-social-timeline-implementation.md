# Social Timeline Collector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first working local milestone of the social timeline collector: a TypeScript/React/Vite/Node app that uses fixture collectors to exercise account configuration, scheduling, SQLite persistence, timeline browsing, detail views, manual collection, and HTML/Markdown export.

**Architecture:** The app is a local-first single-user system with a React UI, a small Node HTTP API, an in-process scheduler, SQLite persistence through Node's `node:sqlite`, and collector adapters behind a shared interface. Version 1 proves the durable product path with fixture collectors; live Weibo/X adapters plug into the same collector interface in a later task once a specific data source/API choice is approved.

**Tech Stack:** TypeScript, React, Vite, Vitest, Testing Library, Node.js, `node:sqlite`, CSS.

---

## Scope

This plan implements the first milestone from the approved spec:

- Local web app.
- Fixture-backed Weibo/X-like collectors.
- SQLite storage and dedupe.
- Manual and scheduled collection paths.
- Unified timeline, filters, detail view, and exports.
- Structured adapter interfaces for future live Weibo/X collection.

This plan intentionally does not implement real scraping or authenticated collection. Those need a separate data-source decision because X and Weibo access methods change often and can involve platform terms, rate limits, credentials, or paid APIs.

## File Structure

Create this structure:

```text
package.json
tsconfig.json
tsconfig.node.json
vite.config.ts
vitest.config.ts
index.html
src/
  client/
    App.tsx
    api.ts
    main.tsx
    styles.css
    components/
      AccountFilter.tsx
      PostCard.tsx
      PostDetail.tsx
      TimelineToolbar.tsx
  server/
    api/
      router.ts
      server.ts
      server.test.ts
    collection/
      collectionService.ts
      collectionService.test.ts
      normalize.ts
    collectors/
      fixtureCollector.ts
      types.ts
      unsupportedLiveCollector.ts
    db/
      database.ts
      repositories.ts
      repositories.test.ts
      schema.ts
    export/
      exporters.ts
      exporters.test.ts
    scheduler/
      scheduler.ts
      scheduler.test.ts
    seed.ts
    main.ts
    types/
      node-sqlite.d.ts
  shared/
    filters.ts
    filters.test.ts
    schedule.ts
    schedule.test.ts
    types.ts
  test/
    setup.ts
```

Responsibilities:

- `src/shared/*`: shared types, filter logic, and schedule calculations with no browser or database dependencies.
- `src/server/db/*`: SQLite connection, schema creation, repository functions, and data mapping.
- `src/server/collectors/*`: adapter contract and fixture data sources.
- `src/server/collection/*`: normalize source items and upsert them through storage.
- `src/server/export/*`: HTML and Markdown export from canonical posts.
- `src/server/api/*`: testable API handler and Node HTTP server wrapper.
- `src/server/scheduler/*`: in-process due-account runner.
- `src/client/*`: React UI that calls the API and renders the working timeline.

## Task 1: Project Tooling And Smoke Test

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `index.html`
- Create: `src/test/setup.ts`
- Create: `src/shared/smoke.test.ts`
- Modify: `.gitignore`

- [ ] **Step 1: Write the initial package and TypeScript/Vite config files**

Create `package.json`:

```json
{
  "name": "social-timeline-collector",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "concurrently \"npm:dev:api\" \"npm:dev:web\"",
    "dev:api": "tsx watch src/server/main.ts",
    "dev:web": "vite --host 127.0.0.1",
    "build": "tsc -p tsconfig.json && vite build",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@vitejs/plugin-react": "^5.0.0",
    "concurrently": "^9.0.0",
    "lucide-react": "^0.468.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tsx": "^4.0.0",
    "vite": "^7.0.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.0.0",
    "@testing-library/react": "^16.0.0",
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "jsdom": "^26.0.0",
    "typescript": "^5.0.0",
    "vitest": "^3.0.0"
  }
}
```

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "useDefineForClassFields": true,
    "lib": ["DOM", "DOM.Iterable", "ES2023"],
    "allowJs": false,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "module": "ESNext",
    "moduleResolution": "Node",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "types": ["node", "vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "vite.config.ts", "vitest.config.ts"]
}
```

Create `tsconfig.node.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Node"
  },
  "include": ["vite.config.ts", "vitest.config.ts", "src/server/**/*.ts"]
}
```

Create `vite.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:4174"
    }
  }
});
```

Create `vitest.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["src/test/setup.ts"],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"]
  }
});
```

Create `index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Social Timeline Collector</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client/main.tsx"></script>
  </body>
</html>
```

Create `src/test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

Modify `.gitignore` so it contains:

```gitignore
.superpowers/
node_modules/
dist/
data/
coverage/
*.log
```

- [ ] **Step 2: Install dependencies**

Run:

```bash
npm install
```

Expected: `package-lock.json` is created and npm exits successfully.

- [ ] **Step 3: Add a smoke test**

Create `src/shared/smoke.test.ts`:

```ts
import { describe, expect, it } from "vitest";

describe("tooling", () => {
  it("runs vitest", () => {
    expect("timeline").toContain("time");
  });
});
```

- [ ] **Step 4: Run the smoke test**

Run:

```bash
npm test -- src/shared/smoke.test.ts
```

Expected: PASS with `1 test`.

- [ ] **Step 5: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.json tsconfig.node.json vite.config.ts vitest.config.ts index.html src/test/setup.ts src/shared/smoke.test.ts
git commit -m "chore: scaffold timeline app tooling"
```

## Task 2: Shared Domain Types, Scheduling, And Filtering

**Files:**
- Create: `src/shared/types.ts`
- Create: `src/shared/schedule.ts`
- Create: `src/shared/schedule.test.ts`
- Create: `src/shared/filters.ts`
- Create: `src/shared/filters.test.ts`
- Delete: `src/shared/smoke.test.ts`

- [ ] **Step 1: Write failing schedule tests**

Create `src/shared/schedule.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getNextRunAt, isDueForRun } from "./schedule";
import type { AccountConfig } from "./types";

const baseAccount: AccountConfig = {
  id: "acc_1",
  platform: "weibo",
  sourceId: "weibo-100",
  handle: "finance_a",
  displayName: "Finance A",
  enabled: true,
  scheduleType: "interval",
  scheduleValue: "30",
  createdAt: "2026-05-29T00:00:00.000Z",
  updatedAt: "2026-05-29T00:00:00.000Z"
};

describe("schedule", () => {
  it("computes the next interval run from the previous run time", () => {
    const next = getNextRunAt(
      { type: "interval", value: "30" },
      new Date("2026-05-29T12:00:00.000Z")
    );

    expect(next.toISOString()).toBe("2026-05-29T12:30:00.000Z");
  });

  it("computes the next fixed daily run after the previous run time", () => {
    const next = getNextRunAt(
      { type: "fixed_times", value: "09:00,12:00,18:00,23:00" },
      new Date("2026-05-29T12:01:00.000Z")
    );

    expect(next.toISOString().slice(11, 16)).toBe("18:00");
  });

  it("marks enabled accounts due when now is past the next run", () => {
    expect(
      isDueForRun({
        account: baseAccount,
        latestFinishedAt: "2026-05-29T12:00:00.000Z",
        now: new Date("2026-05-29T12:31:00.000Z")
      })
    ).toBe(true);
  });

  it("does not mark disabled accounts due", () => {
    expect(
      isDueForRun({
        account: { ...baseAccount, enabled: false },
        latestFinishedAt: "2026-05-29T12:00:00.000Z",
        now: new Date("2026-05-29T12:31:00.000Z")
      })
    ).toBe(false);
  });
});
```

- [ ] **Step 2: Write failing filter tests**

Create `src/shared/filters.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { filterPosts } from "./filters";
import type { TimelinePost } from "./types";

const posts: TimelinePost[] = [
  {
    id: "post_1",
    platform: "weibo",
    accountId: "acc_1",
    sourcePostId: "w1",
    canonicalUrl: "https://weibo.example/w1",
    publishedAt: "2026-05-29T10:00:00.000Z",
    collectedAt: "2026-05-29T10:05:00.000Z",
    authorName: "Finance A",
    authorHandle: "finance_a",
    text: "Market liquidity improved today.",
    media: []
  },
  {
    id: "post_2",
    platform: "x",
    accountId: "acc_2",
    sourcePostId: "x1",
    canonicalUrl: "https://x.example/x1",
    publishedAt: "2026-05-29T11:00:00.000Z",
    collectedAt: "2026-05-29T11:05:00.000Z",
    authorName: "Institution B",
    authorHandle: "inst_b",
    text: "Policy signal from the afternoon meeting.",
    media: []
  }
];

describe("filterPosts", () => {
  it("filters by platform and query", () => {
    const result = filterPosts(posts, { platform: "x", query: "policy", sort: "newest" });
    expect(result.map((post) => post.id)).toEqual(["post_2"]);
  });

  it("sorts oldest first when requested", () => {
    const result = filterPosts(posts, { platform: "all", query: "", sort: "oldest" });
    expect(result.map((post) => post.id)).toEqual(["post_1", "post_2"]);
  });
});
```

- [ ] **Step 3: Run tests and verify failure**

Run:

```bash
npm test -- src/shared/schedule.test.ts src/shared/filters.test.ts
```

Expected: FAIL because `types`, `schedule`, and `filters` do not exist yet.

- [ ] **Step 4: Implement shared types**

Create `src/shared/types.ts`:

```ts
export type Platform = "weibo" | "x";

export type ScheduleType = "interval" | "fixed_times";

export type SortOrder = "newest" | "oldest";

export type AccountConfig = {
  id: string;
  platform: Platform;
  sourceId: string;
  handle: string;
  displayName: string;
  enabled: boolean;
  scheduleType: ScheduleType;
  scheduleValue: string;
  createdAt: string;
  updatedAt: string;
};

export type TimelineMedia = {
  id?: string;
  mediaType: "image" | "video" | "link";
  url: string;
  previewUrl?: string;
  altText?: string;
  sortOrder: number;
};

export type TimelinePost = {
  id: string;
  platform: Platform;
  accountId: string;
  sourcePostId?: string;
  canonicalUrl?: string;
  publishedAt: string;
  collectedAt: string;
  authorName: string;
  authorHandle: string;
  text: string;
  quoteText?: string;
  quoteUrl?: string;
  repostUrl?: string;
  media: TimelineMedia[];
};

export type TimelineFilters = {
  platform: Platform | "all";
  accountId?: string;
  query: string;
  from?: string;
  to?: string;
  sort: SortOrder;
};

export type CollectionRun = {
  id: string;
  accountId: string;
  startedAt: string;
  finishedAt?: string;
  status: "running" | "success" | "error";
  itemsSeen: number;
  itemsInserted: number;
  itemsUpdated: number;
  errorMessage?: string;
};
```

- [ ] **Step 5: Implement schedule helpers**

Create `src/shared/schedule.ts`:

```ts
import type { AccountConfig, ScheduleType } from "./types";

export type ScheduleConfig = {
  type: ScheduleType;
  value: string;
};

export type DueCheck = {
  account: AccountConfig;
  latestFinishedAt?: string;
  now: Date;
};

export function getNextRunAt(schedule: ScheduleConfig, after: Date): Date {
  if (schedule.type === "interval") {
    const minutes = Number.parseInt(schedule.value, 10);
    if (!Number.isFinite(minutes) || minutes < 1) {
      throw new Error(`Invalid interval schedule value: ${schedule.value}`);
    }
    return new Date(after.getTime() + minutes * 60_000);
  }

  const times = parseFixedTimes(schedule.value);
  const afterMinutes = after.getHours() * 60 + after.getMinutes();

  for (const minutes of times) {
    if (minutes > afterMinutes) {
      return dateAtLocalMinutes(after, minutes);
    }
  }

  const tomorrow = new Date(after);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return dateAtLocalMinutes(tomorrow, times[0]);
}

export function isDueForRun({ account, latestFinishedAt, now }: DueCheck): boolean {
  if (!account.enabled) return false;
  if (!latestFinishedAt) return true;
  const nextRun = getNextRunAt(
    { type: account.scheduleType, value: account.scheduleValue },
    new Date(latestFinishedAt)
  );
  return now.getTime() >= nextRun.getTime();
}

export function parseFixedTimes(value: string): number[] {
  const minutes = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = /^(\d{2}):(\d{2})$/.exec(part);
      if (!match) throw new Error(`Invalid fixed time: ${part}`);
      const hour = Number.parseInt(match[1], 10);
      const minute = Number.parseInt(match[2], 10);
      if (hour > 23 || minute > 59) throw new Error(`Invalid fixed time: ${part}`);
      return hour * 60 + minute;
    })
    .sort((a, b) => a - b);

  if (minutes.length === 0) throw new Error("At least one fixed time is required");
  return [...new Set(minutes)];
}

function dateAtLocalMinutes(base: Date, minutes: number): Date {
  const result = new Date(base);
  result.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return result;
}
```

- [ ] **Step 6: Implement timeline filters**

Create `src/shared/filters.ts`:

```ts
import type { TimelineFilters, TimelinePost } from "./types";

export function filterPosts(posts: TimelinePost[], filters: TimelineFilters): TimelinePost[] {
  const query = filters.query.trim().toLowerCase();

  return posts
    .filter((post) => filters.platform === "all" || post.platform === filters.platform)
    .filter((post) => !filters.accountId || post.accountId === filters.accountId)
    .filter((post) => !filters.from || post.publishedAt >= `${filters.from}T00:00:00.000Z`)
    .filter((post) => !filters.to || post.publishedAt <= `${filters.to}T23:59:59.999Z`)
    .filter((post) => {
      if (!query) return true;
      return [
        post.text,
        post.authorName,
        post.authorHandle,
        post.canonicalUrl ?? "",
        post.quoteText ?? "",
        post.quoteUrl ?? ""
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => {
      const diff = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
      return filters.sort === "oldest" ? diff : -diff;
    });
}
```

- [ ] **Step 7: Remove the smoke test and run shared tests**

Run:

```bash
rm src/shared/smoke.test.ts
npm test -- src/shared/schedule.test.ts src/shared/filters.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/shared
git commit -m "feat: add shared timeline types and schedule logic"
```

## Task 3: SQLite Schema And Repositories

**Files:**
- Create: `src/server/types/node-sqlite.d.ts`
- Create: `src/server/db/schema.ts`
- Create: `src/server/db/database.ts`
- Create: `src/server/db/repositories.ts`
- Create: `src/server/db/repositories.test.ts`

- [ ] **Step 1: Write failing repository tests**

Create `src/server/db/repositories.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type AppDatabase } from "./database";
import { ensureSchema } from "./schema";
import {
  createCollectionRun,
  finishCollectionRun,
  listAccounts,
  listPosts,
  seedDefaultAccounts,
  upsertPost
} from "./repositories";

let db: AppDatabase;

beforeEach(() => {
  db = createDatabase(":memory:");
  ensureSchema(db);
});

afterEach(() => db.close());

describe("repositories", () => {
  it("seeds default accounts", () => {
    seedDefaultAccounts(db);
    const accounts = listAccounts(db);
    expect(accounts).toHaveLength(2);
    expect(accounts.map((account) => account.platform).sort()).toEqual(["weibo", "x"]);
  });

  it("upserts posts by platform and source post id", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];

    const first = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-1",
      canonicalUrl: "https://example.com/source-1",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Initial text",
      rawJson: JSON.stringify({ version: 1 }),
      media: [{ mediaType: "image", url: "https://example.com/a.jpg", sortOrder: 0 }]
    });

    const second = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-1",
      canonicalUrl: "https://example.com/source-1",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:10:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Updated text",
      rawJson: JSON.stringify({ version: 2 }),
      media: [{ mediaType: "link", url: "https://example.com/story", sortOrder: 0 }]
    });

    expect(first.inserted).toBe(true);
    expect(second.inserted).toBe(false);
    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(posts).toHaveLength(1);
    expect(posts[0].text).toBe("Updated text");
    expect(posts[0].media[0].mediaType).toBe("link");
  });

  it("records collection run counts", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];
    const run = createCollectionRun(db, account.id);
    finishCollectionRun(db, run.id, {
      status: "success",
      itemsSeen: 2,
      itemsInserted: 1,
      itemsUpdated: 1
    });

    const rows = db.prepare("select * from collection_runs where id = ?").all(run.id);
    expect(rows[0]).toMatchObject({ status: "success", items_seen: 2 });
  });
});
```

- [ ] **Step 2: Run the repository tests and verify failure**

Run:

```bash
npm test -- src/server/db/repositories.test.ts
```

Expected: FAIL because database modules do not exist.

- [ ] **Step 3: Add local TypeScript declarations for `node:sqlite`**

Create `src/server/types/node-sqlite.d.ts`:

```ts
declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string);
    close(): void;
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
  }

  export class StatementSync {
    all(...params: unknown[]): Record<string, unknown>[];
    get(...params: unknown[]): Record<string, unknown> | undefined;
    run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
  }
}
```

- [ ] **Step 4: Implement the database wrapper**

Create `src/server/db/database.ts`:

```ts
import { DatabaseSync } from "node:sqlite";

export type AppDatabase = DatabaseSync;

export function createDatabase(path: string): AppDatabase {
  return new DatabaseSync(path);
}
```

- [ ] **Step 5: Implement the SQLite schema**

Create `src/server/db/schema.ts`:

```ts
import type { AppDatabase } from "./database";

export function ensureSchema(db: AppDatabase): void {
  db.exec(`
    create table if not exists accounts (
      id text primary key,
      platform text not null,
      source_id text not null,
      handle text not null,
      display_name text not null,
      enabled integer not null,
      schedule_type text not null,
      schedule_value text not null,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists collection_runs (
      id text primary key,
      account_id text not null,
      started_at text not null,
      finished_at text,
      status text not null,
      items_seen integer not null default 0,
      items_inserted integer not null default 0,
      items_updated integer not null default 0,
      error_message text,
      foreign key (account_id) references accounts(id)
    );

    create table if not exists posts (
      id text primary key,
      platform text not null,
      account_id text not null,
      source_post_id text,
      canonical_url text,
      published_at text not null,
      collected_at text not null,
      author_name text not null,
      author_handle text not null,
      text text not null,
      content_format text not null default 'plain',
      quote_text text,
      quote_url text,
      repost_url text,
      raw_json text not null,
      created_at text not null,
      updated_at text not null,
      foreign key (account_id) references accounts(id)
    );

    create unique index if not exists posts_source_id_unique
      on posts(platform, source_post_id)
      where source_post_id is not null;

    create unique index if not exists posts_canonical_url_unique
      on posts(platform, canonical_url)
      where source_post_id is null and canonical_url is not null;

    create table if not exists post_media (
      id text primary key,
      post_id text not null,
      media_type text not null,
      url text not null,
      preview_url text,
      alt_text text,
      sort_order integer not null,
      foreign key (post_id) references posts(id) on delete cascade
    );
  `);
}
```

- [ ] **Step 6: Implement repositories**

Create `src/server/db/repositories.ts` with these exported functions:

```ts
import { filterPosts } from "../../shared/filters";
import type {
  AccountConfig,
  CollectionRun,
  Platform,
  TimelineFilters,
  TimelineMedia,
  TimelinePost
} from "../../shared/types";
import type { AppDatabase } from "./database";

type PostInput = Omit<TimelinePost, "id" | "media"> & {
  rawJson: string;
  media: Omit<TimelineMedia, "id">[];
};

type FinishRunInput = {
  status: "success" | "error";
  itemsSeen: number;
  itemsInserted: number;
  itemsUpdated: number;
  errorMessage?: string;
};

export function seedDefaultAccounts(db: AppDatabase): void {
  const now = new Date().toISOString();
  const accounts: AccountConfig[] = [
    {
      id: "acc_weibo_fixture",
      platform: "weibo",
      sourceId: "fixture-weibo",
      handle: "weibo_fixture",
      displayName: "Weibo Fixture",
      enabled: true,
      scheduleType: "interval",
      scheduleValue: "30",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "acc_x_fixture",
      platform: "x",
      sourceId: "fixture-x",
      handle: "x_fixture",
      displayName: "X Fixture",
      enabled: true,
      scheduleType: "interval",
      scheduleValue: "30",
      createdAt: now,
      updatedAt: now
    }
  ];

  const statement = db.prepare(`
    insert or ignore into accounts (
      id, platform, source_id, handle, display_name, enabled,
      schedule_type, schedule_value, created_at, updated_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const account of accounts) {
    statement.run(
      account.id,
      account.platform,
      account.sourceId,
      account.handle,
      account.displayName,
      account.enabled ? 1 : 0,
      account.scheduleType,
      account.scheduleValue,
      account.createdAt,
      account.updatedAt
    );
  }
}

export function listAccounts(db: AppDatabase): AccountConfig[] {
  return db
    .prepare("select * from accounts order by platform asc, display_name asc")
    .all()
    .map(mapAccount);
}

export function createCollectionRun(db: AppDatabase, accountId: string): CollectionRun {
  const run: CollectionRun = {
    id: crypto.randomUUID(),
    accountId,
    startedAt: new Date().toISOString(),
    status: "running",
    itemsSeen: 0,
    itemsInserted: 0,
    itemsUpdated: 0
  };

  db.prepare(`
    insert into collection_runs (
      id, account_id, started_at, status, items_seen, items_inserted, items_updated
    ) values (?, ?, ?, ?, ?, ?, ?)
  `).run(run.id, run.accountId, run.startedAt, run.status, 0, 0, 0);

  return run;
}

export function finishCollectionRun(db: AppDatabase, runId: string, input: FinishRunInput): void {
  db.prepare(`
    update collection_runs
       set finished_at = ?, status = ?, items_seen = ?, items_inserted = ?,
           items_updated = ?, error_message = ?
     where id = ?
  `).run(
    new Date().toISOString(),
    input.status,
    input.itemsSeen,
    input.itemsInserted,
    input.itemsUpdated,
    input.errorMessage ?? null,
    runId
  );
}

export function latestSuccessfulRunForAccount(db: AppDatabase, accountId: string): CollectionRun | undefined {
  const row = db
    .prepare(`
      select * from collection_runs
       where account_id = ? and status = 'success' and finished_at is not null
       order by finished_at desc
       limit 1
    `)
    .get(accountId);
  return row ? mapRun(row) : undefined;
}

export function listRecentRuns(db: AppDatabase): CollectionRun[] {
  return db
    .prepare("select * from collection_runs order by started_at desc limit 25")
    .all()
    .map(mapRun);
}

export function upsertPost(db: AppDatabase, input: PostInput): { id: string; inserted: boolean } {
  const existing = findExistingPost(db, input.platform, input.sourcePostId, input.canonicalUrl);
  const now = new Date().toISOString();
  const id = existing?.id ?? crypto.randomUUID();

  if (existing) {
    db.prepare(`
      update posts
         set canonical_url = ?, published_at = ?, collected_at = ?, author_name = ?,
             author_handle = ?, text = ?, quote_text = ?, quote_url = ?,
             repost_url = ?, raw_json = ?, updated_at = ?
       where id = ?
    `).run(
      input.canonicalUrl ?? null,
      input.publishedAt,
      input.collectedAt,
      input.authorName,
      input.authorHandle,
      input.text,
      input.quoteText ?? null,
      input.quoteUrl ?? null,
      input.repostUrl ?? null,
      input.rawJson,
      now,
      id
    );
    replaceMedia(db, id, input.media);
    return { id, inserted: false };
  }

  db.prepare(`
    insert into posts (
      id, platform, account_id, source_post_id, canonical_url, published_at,
      collected_at, author_name, author_handle, text, quote_text, quote_url,
      repost_url, raw_json, created_at, updated_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.platform,
    input.accountId,
    input.sourcePostId ?? null,
    input.canonicalUrl ?? null,
    input.publishedAt,
    input.collectedAt,
    input.authorName,
    input.authorHandle,
    input.text,
    input.quoteText ?? null,
    input.quoteUrl ?? null,
    input.repostUrl ?? null,
    input.rawJson,
    now,
    now
  );
  replaceMedia(db, id, input.media);
  return { id, inserted: true };
}

export function listPosts(db: AppDatabase, filters: TimelineFilters): TimelinePost[] {
  const posts = db
    .prepare("select * from posts order by published_at desc")
    .all()
    .map((row) => mapPost(db, row));
  return filterPosts(posts, filters);
}

export function getPostById(db: AppDatabase, id: string): TimelinePost | undefined {
  const row = db.prepare("select * from posts where id = ?").get(id);
  return row ? mapPost(db, row) : undefined;
}

function findExistingPost(
  db: AppDatabase,
  platform: Platform,
  sourcePostId?: string,
  canonicalUrl?: string
): { id: string } | undefined {
  if (sourcePostId) {
    const row = db
      .prepare("select id from posts where platform = ? and source_post_id = ?")
      .get(platform, sourcePostId);
    if (row) return row as { id: string };
  }
  if (canonicalUrl) {
    const row = db
      .prepare("select id from posts where platform = ? and canonical_url = ?")
      .get(platform, canonicalUrl);
    if (row) return row as { id: string };
  }
  return undefined;
}

function replaceMedia(db: AppDatabase, postId: string, media: Omit<TimelineMedia, "id">[]): void {
  db.prepare("delete from post_media where post_id = ?").run(postId);
  const statement = db.prepare(`
    insert into post_media (id, post_id, media_type, url, preview_url, alt_text, sort_order)
    values (?, ?, ?, ?, ?, ?, ?)
  `);
  media.forEach((item, index) => {
    statement.run(
      crypto.randomUUID(),
      postId,
      item.mediaType,
      item.url,
      item.previewUrl ?? null,
      item.altText ?? null,
      item.sortOrder ?? index
    );
  });
}

function mapAccount(row: Record<string, unknown>): AccountConfig {
  return {
    id: String(row.id),
    platform: row.platform as Platform,
    sourceId: String(row.source_id),
    handle: String(row.handle),
    displayName: String(row.display_name),
    enabled: Number(row.enabled) === 1,
    scheduleType: row.schedule_type as AccountConfig["scheduleType"],
    scheduleValue: String(row.schedule_value),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

function mapRun(row: Record<string, unknown>): CollectionRun {
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    startedAt: String(row.started_at),
    finishedAt: row.finished_at ? String(row.finished_at) : undefined,
    status: row.status as CollectionRun["status"],
    itemsSeen: Number(row.items_seen),
    itemsInserted: Number(row.items_inserted),
    itemsUpdated: Number(row.items_updated),
    errorMessage: row.error_message ? String(row.error_message) : undefined
  };
}

function mapPost(db: AppDatabase, row: Record<string, unknown>): TimelinePost {
  const media = db
    .prepare("select * from post_media where post_id = ? order by sort_order asc")
    .all(String(row.id))
    .map((mediaRow) => ({
      id: String(mediaRow.id),
      mediaType: mediaRow.media_type as TimelineMedia["mediaType"],
      url: String(mediaRow.url),
      previewUrl: mediaRow.preview_url ? String(mediaRow.preview_url) : undefined,
      altText: mediaRow.alt_text ? String(mediaRow.alt_text) : undefined,
      sortOrder: Number(mediaRow.sort_order)
    }));

  return {
    id: String(row.id),
    platform: row.platform as Platform,
    accountId: String(row.account_id),
    sourcePostId: row.source_post_id ? String(row.source_post_id) : undefined,
    canonicalUrl: row.canonical_url ? String(row.canonical_url) : undefined,
    publishedAt: String(row.published_at),
    collectedAt: String(row.collected_at),
    authorName: String(row.author_name),
    authorHandle: String(row.author_handle),
    text: String(row.text),
    quoteText: row.quote_text ? String(row.quote_text) : undefined,
    quoteUrl: row.quote_url ? String(row.quote_url) : undefined,
    repostUrl: row.repost_url ? String(row.repost_url) : undefined,
    media
  };
}
```

- [ ] **Step 7: Run repository tests**

Run:

```bash
npm test -- src/server/db/repositories.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/server/db src/server/types
git commit -m "feat: add sqlite repositories"
```

## Task 4: Collector Adapter Contract And Collection Service

**Files:**
- Create: `src/server/collectors/types.ts`
- Create: `src/server/collectors/fixtureCollector.ts`
- Create: `src/server/collectors/unsupportedLiveCollector.ts`
- Create: `src/server/collection/normalize.ts`
- Create: `src/server/collection/collectionService.ts`
- Create: `src/server/collection/collectionService.test.ts`

- [ ] **Step 1: Write failing collection service tests**

Create `src/server/collection/collectionService.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type AppDatabase } from "../db/database";
import { listAccounts, listPosts, seedDefaultAccounts } from "../db/repositories";
import { ensureSchema } from "../db/schema";
import { createFixtureRegistry } from "../collectors/fixtureCollector";
import { collectAccount, collectAllAccounts } from "./collectionService";

let db: AppDatabase;

beforeEach(() => {
  db = createDatabase(":memory:");
  ensureSchema(db);
  seedDefaultAccounts(db);
});

afterEach(() => db.close());

describe("collectionService", () => {
  it("collects fixture posts for one account", async () => {
    const registry = createFixtureRegistry();
    const account = listAccounts(db).find((item) => item.platform === "weibo");
    if (!account) throw new Error("Missing fixture account");

    const result = await collectAccount(db, registry, account);
    expect(result.status).toBe("success");
    expect(result.itemsSeen).toBeGreaterThan(0);

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(posts.some((post) => post.platform === "weibo")).toBe(true);
  });

  it("collects all enabled accounts and deduplicates repeated runs", async () => {
    const registry = createFixtureRegistry();
    await collectAllAccounts(db, registry);
    await collectAllAccounts(db, registry);

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    const uniqueKeys = new Set(posts.map((post) => `${post.platform}:${post.sourcePostId}`));
    expect(uniqueKeys.size).toBe(posts.length);
  });
});
```

- [ ] **Step 2: Run collection tests and verify failure**

Run:

```bash
npm test -- src/server/collection/collectionService.test.ts
```

Expected: FAIL because collector and collection modules do not exist.

- [ ] **Step 3: Implement collector types**

Create `src/server/collectors/types.ts`:

```ts
import type { AccountConfig, Platform, TimelineMedia } from "../../shared/types";

export type CollectRequest = {
  account: AccountConfig;
  since?: Date;
  limit?: number;
};

export type CollectedQuote = {
  text?: string;
  url?: string;
};

export type CollectedItem = {
  sourceId?: string;
  canonicalUrl?: string;
  publishedAt?: Date;
  authorName?: string;
  authorHandle?: string;
  text: string;
  media: Omit<TimelineMedia, "id">[];
  quote?: CollectedQuote;
  repostUrl?: string;
  raw: unknown;
};

export interface CollectorAdapter {
  platform: Platform;
  collect(request: CollectRequest): Promise<CollectedItem[]>;
}

export type CollectorRegistry = Record<Platform, CollectorAdapter>;
```

- [ ] **Step 4: Implement fixture collectors**

Create `src/server/collectors/fixtureCollector.ts`:

```ts
import type { CollectorAdapter, CollectorRegistry, CollectedItem } from "./types";

const weiboItems: CollectedItem[] = [
  {
    sourceId: "fixture-weibo-1",
    canonicalUrl: "https://weibo.example/fixture-weibo-1",
    publishedAt: new Date("2026-05-29T09:20:00.000Z"),
    authorName: "Weibo Fixture",
    authorHandle: "weibo_fixture",
    text: "A public Weibo-style post with market context and a link saved in full.",
    media: [{ mediaType: "link", url: "https://example.com/report", sortOrder: 0 }],
    raw: { fixture: true, platform: "weibo", id: "fixture-weibo-1" }
  },
  {
    sourceId: "fixture-weibo-2",
    canonicalUrl: "https://weibo.example/fixture-weibo-2",
    publishedAt: new Date("2026-05-29T11:45:00.000Z"),
    authorName: "Weibo Fixture",
    authorHandle: "weibo_fixture",
    text: "Second Weibo-style update. This one includes an image URL for media persistence.",
    media: [{ mediaType: "image", url: "https://example.com/chart.jpg", sortOrder: 0 }],
    raw: { fixture: true, platform: "weibo", id: "fixture-weibo-2" }
  }
];

const xItems: CollectedItem[] = [
  {
    sourceId: "fixture-x-1",
    canonicalUrl: "https://x.example/fixture-x-1",
    publishedAt: new Date("2026-05-29T10:15:00.000Z"),
    authorName: "X Fixture",
    authorHandle: "x_fixture",
    text: "A public X-style post. The adapter keeps the complete captured text.",
    media: [],
    quote: { text: "Quoted source context", url: "https://x.example/quoted" },
    raw: { fixture: true, platform: "x", id: "fixture-x-1" }
  },
  {
    sourceId: "fixture-x-2",
    canonicalUrl: "https://x.example/fixture-x-2",
    publishedAt: new Date("2026-05-29T12:25:00.000Z"),
    authorName: "X Fixture",
    authorHandle: "x_fixture",
    text: "A longer X-style post used to check card collapsing and detail rendering in the UI. It contains enough words to exercise long text behavior without depending on a live platform.",
    media: [{ mediaType: "link", url: "https://example.com/thread", sortOrder: 0 }],
    raw: { fixture: true, platform: "x", id: "fixture-x-2" }
  }
];

export function createFixtureRegistry(): CollectorRegistry {
  return {
    weibo: createFixtureCollector("weibo", weiboItems),
    x: createFixtureCollector("x", xItems)
  };
}

function createFixtureCollector(
  platform: CollectorAdapter["platform"],
  items: CollectedItem[]
): CollectorAdapter {
  return {
    platform,
    async collect({ since, limit }) {
      const filtered = since
        ? items.filter((item) => item.publishedAt && item.publishedAt.getTime() >= since.getTime())
        : items;
      return filtered.slice(0, limit ?? filtered.length);
    }
  };
}
```

- [ ] **Step 5: Implement unsupported live collector for explicit future boundary**

Create `src/server/collectors/unsupportedLiveCollector.ts`:

```ts
import type { CollectorAdapter, Platform } from "./types";

export function createUnsupportedLiveCollector(platform: Platform): CollectorAdapter {
  return {
    platform,
    async collect() {
      throw new Error(
        `Live ${platform} collection is not configured in this milestone. ` +
          "Choose an approved API or data service before enabling this adapter."
      );
    }
  };
}
```

- [ ] **Step 6: Implement normalization**

Create `src/server/collection/normalize.ts`:

```ts
import type { AccountConfig } from "../../shared/types";
import type { CollectedItem } from "../collectors/types";

export function normalizeCollectedItem(account: AccountConfig, item: CollectedItem) {
  const collectedAt = new Date().toISOString();
  return {
    platform: account.platform,
    accountId: account.id,
    sourcePostId: item.sourceId,
    canonicalUrl: item.canonicalUrl,
    publishedAt: (item.publishedAt ?? new Date()).toISOString(),
    collectedAt,
    authorName: item.authorName ?? account.displayName,
    authorHandle: item.authorHandle ?? account.handle,
    text: item.text,
    quoteText: item.quote?.text,
    quoteUrl: item.quote?.url,
    repostUrl: item.repostUrl,
    rawJson: JSON.stringify(item.raw),
    media: item.media
  };
}
```

- [ ] **Step 7: Implement collection service**

Create `src/server/collection/collectionService.ts`:

```ts
import type { AccountConfig, CollectionRun } from "../../shared/types";
import type { CollectorRegistry } from "../collectors/types";
import type { AppDatabase } from "../db/database";
import {
  createCollectionRun,
  finishCollectionRun,
  latestSuccessfulRunForAccount,
  listAccounts,
  upsertPost
} from "../db/repositories";
import { normalizeCollectedItem } from "./normalize";

export async function collectAllAccounts(
  db: AppDatabase,
  registry: CollectorRegistry
): Promise<CollectionRun[]> {
  const accounts = listAccounts(db).filter((account) => account.enabled);
  const runs: CollectionRun[] = [];
  for (const account of accounts) {
    runs.push(await collectAccount(db, registry, account));
  }
  return runs;
}

export async function collectAccount(
  db: AppDatabase,
  registry: CollectorRegistry,
  account: AccountConfig
): Promise<CollectionRun> {
  const run = createCollectionRun(db, account.id);

  try {
    const latest = latestSuccessfulRunForAccount(db, account.id);
    const since = latest?.finishedAt ? new Date(latest.finishedAt) : undefined;
    const items = await registry[account.platform].collect({ account, since, limit: 50 });

    let itemsInserted = 0;
    let itemsUpdated = 0;
    for (const item of items) {
      const result = upsertPost(db, normalizeCollectedItem(account, item));
      if (result.inserted) itemsInserted += 1;
      else itemsUpdated += 1;
    }

    finishCollectionRun(db, run.id, {
      status: "success",
      itemsSeen: items.length,
      itemsInserted,
      itemsUpdated
    });
  } catch (error) {
    finishCollectionRun(db, run.id, {
      status: "error",
      itemsSeen: 0,
      itemsInserted: 0,
      itemsUpdated: 0,
      errorMessage: error instanceof Error ? error.message : String(error)
    });
  }

  const latestRun = latestSuccessfulRunForAccount(db, account.id);
  return latestRun ?? { ...run, status: "error", finishedAt: new Date().toISOString() };
}
```

- [ ] **Step 8: Run collection tests**

Run:

```bash
npm test -- src/server/collection/collectionService.test.ts
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/server/collectors src/server/collection
git commit -m "feat: add fixture collection pipeline"
```

## Task 5: Exporters

**Files:**
- Create: `src/server/export/exporters.ts`
- Create: `src/server/export/exporters.test.ts`

- [ ] **Step 1: Write failing export tests**

Create `src/server/export/exporters.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { TimelinePost } from "../../shared/types";
import { exportHtml, exportMarkdown } from "./exporters";

const posts: TimelinePost[] = [
  {
    id: "post_1",
    platform: "weibo",
    accountId: "acc_1",
    sourcePostId: "w1",
    canonicalUrl: "https://weibo.example/w1",
    publishedAt: "2026-05-29T10:00:00.000Z",
    collectedAt: "2026-05-29T10:05:00.000Z",
    authorName: "Finance A",
    authorHandle: "finance_a",
    text: "Full text must be exported.",
    media: [{ mediaType: "image", url: "https://example.com/a.jpg", sortOrder: 0 }]
  }
];

describe("exporters", () => {
  it("exports full Markdown content with source URLs and media", () => {
    const markdown = exportMarkdown(posts);
    expect(markdown).toContain("Full text must be exported.");
    expect(markdown).toContain("https://weibo.example/w1");
    expect(markdown).toContain("https://example.com/a.jpg");
  });

  it("exports escaped HTML content", () => {
    const html = exportHtml([{ ...posts[0], text: "<script>alert(1)</script>" }]);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});
```

- [ ] **Step 2: Run export tests and verify failure**

Run:

```bash
npm test -- src/server/export/exporters.test.ts
```

Expected: FAIL because exporter module does not exist.

- [ ] **Step 3: Implement exporters**

Create `src/server/export/exporters.ts`:

```ts
import type { TimelinePost } from "../../shared/types";

export function exportMarkdown(posts: TimelinePost[]): string {
  const lines = ["# Social Timeline Export", ""];
  for (const post of posts) {
    lines.push(`## ${post.platform.toUpperCase()} - ${post.authorName}`);
    lines.push("");
    lines.push(`- Published: ${post.publishedAt}`);
    lines.push(`- Collected: ${post.collectedAt}`);
    if (post.canonicalUrl) lines.push(`- Original: ${post.canonicalUrl}`);
    lines.push("");
    lines.push(post.text);
    lines.push("");
    if (post.quoteText || post.quoteUrl) {
      lines.push("Quote:");
      if (post.quoteText) lines.push(post.quoteText);
      if (post.quoteUrl) lines.push(post.quoteUrl);
      lines.push("");
    }
    if (post.media.length > 0) {
      lines.push("Media:");
      for (const media of post.media) lines.push(`- ${media.mediaType}: ${media.url}`);
      lines.push("");
    }
  }
  return `${lines.join("\n").trim()}\n`;
}

export function exportHtml(posts: TimelinePost[]): string {
  const items = posts
    .map((post) => {
      const media = post.media
        .map((item) => `<li>${escapeHtml(item.mediaType)}: <a href="${escapeAttribute(item.url)}">${escapeHtml(item.url)}</a></li>`)
        .join("");
      return `
        <article>
          <h2>${escapeHtml(post.platform.toUpperCase())} - ${escapeHtml(post.authorName)}</h2>
          <p><strong>Published:</strong> ${escapeHtml(post.publishedAt)}</p>
          <p><strong>Collected:</strong> ${escapeHtml(post.collectedAt)}</p>
          ${post.canonicalUrl ? `<p><strong>Original:</strong> <a href="${escapeAttribute(post.canonicalUrl)}">${escapeHtml(post.canonicalUrl)}</a></p>` : ""}
          <p>${escapeHtml(post.text).replace(/\n/g, "<br>")}</p>
          ${post.quoteText ? `<blockquote>${escapeHtml(post.quoteText)}</blockquote>` : ""}
          ${post.quoteUrl ? `<p><strong>Quote URL:</strong> <a href="${escapeAttribute(post.quoteUrl)}">${escapeHtml(post.quoteUrl)}</a></p>` : ""}
          ${media ? `<ul>${media}</ul>` : ""}
        </article>
      `;
    })
    .join("\n");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Social Timeline Export</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 920px; margin: 0 auto; padding: 32px; line-height: 1.6; }
    article { border-bottom: 1px solid #ddd; padding: 20px 0; }
  </style>
</head>
<body>
  <h1>Social Timeline Export</h1>
  ${items}
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/`/g, "&#096;");
}
```

- [ ] **Step 4: Run export tests**

Run:

```bash
npm test -- src/server/export/exporters.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/export
git commit -m "feat: add timeline exporters"
```

## Task 6: API Router And Node Server

**Files:**
- Create: `src/server/api/router.ts`
- Create: `src/server/api/server.ts`
- Create: `src/server/api/server.test.ts`

- [ ] **Step 1: Write failing API tests**

Create `src/server/api/server.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFixtureRegistry } from "../collectors/fixtureCollector";
import { collectAllAccounts } from "../collection/collectionService";
import { createDatabase, type AppDatabase } from "../db/database";
import { seedDefaultAccounts } from "../db/repositories";
import { ensureSchema } from "../db/schema";
import { createApiHandler } from "./router";

let db: AppDatabase;

beforeEach(async () => {
  db = createDatabase(":memory:");
  ensureSchema(db);
  seedDefaultAccounts(db);
  await collectAllAccounts(db, createFixtureRegistry());
});

afterEach(() => db.close());

describe("api router", () => {
  it("lists accounts", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });
    const response = await handler({ method: "GET", url: "/api/accounts" });
    expect(response.status).toBe(200);
    expect(response.body.accounts).toHaveLength(2);
  });

  it("lists posts with filters", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });
    const response = await handler({ method: "GET", url: "/api/posts?platform=x&q=public" });
    expect(response.status).toBe(200);
    expect(response.body.posts.every((post: { platform: string }) => post.platform === "x")).toBe(true);
  });

  it("runs collection manually", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });
    const response = await handler({ method: "POST", url: "/api/collect/run" });
    expect(response.status).toBe(200);
    expect(response.body.runs.length).toBe(2);
  });

  it("exports markdown", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });
    const response = await handler({ method: "GET", url: "/api/export?format=markdown" });
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("text/markdown; charset=utf-8");
    expect(response.text).toContain("# Social Timeline Export");
  });
});
```

- [ ] **Step 2: Run API tests and verify failure**

Run:

```bash
npm test -- src/server/api/server.test.ts
```

Expected: FAIL because API modules do not exist.

- [ ] **Step 3: Implement testable router**

Create `src/server/api/router.ts`:

```ts
import type { IncomingMessage } from "node:http";
import type { CollectorRegistry } from "../collectors/types";
import { collectAllAccounts } from "../collection/collectionService";
import type { AppDatabase } from "../db/database";
import { getPostById, listAccounts, listPosts, listRecentRuns } from "../db/repositories";
import { exportHtml, exportMarkdown } from "../export/exporters";
import type { TimelineFilters } from "../../shared/types";

export type ApiRequest = {
  method: string;
  url: string;
};

export type ApiResponse = {
  status: number;
  headers: Record<string, string>;
  body?: unknown;
  text?: string;
};

export type ApiDeps = {
  db: AppDatabase;
  registry: CollectorRegistry;
};

export function createApiHandler({ db, registry }: ApiDeps) {
  return async function handle(request: ApiRequest): Promise<ApiResponse> {
    const url = new URL(request.url, "http://127.0.0.1");

    if (request.method === "GET" && url.pathname === "/api/accounts") {
      return json({ accounts: listAccounts(db) });
    }

    if (request.method === "GET" && url.pathname === "/api/posts") {
      return json({ posts: listPosts(db, filtersFromUrl(url)) });
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/posts/")) {
      const id = decodeURIComponent(url.pathname.replace("/api/posts/", ""));
      const post = getPostById(db, id);
      return post ? json({ post }) : json({ error: "Post not found" }, 404);
    }

    if (request.method === "POST" && url.pathname === "/api/collect/run") {
      const runs = await collectAllAccounts(db, registry);
      return json({ runs });
    }

    if (request.method === "GET" && url.pathname === "/api/runs") {
      return json({ runs: listRecentRuns(db) });
    }

    if (request.method === "GET" && url.pathname === "/api/export") {
      const posts = listPosts(db, filtersFromUrl(url));
      const format = url.searchParams.get("format") ?? "markdown";
      if (format === "html") {
        return text(exportHtml(posts), "text/html; charset=utf-8");
      }
      return text(exportMarkdown(posts), "text/markdown; charset=utf-8");
    }

    return json({ error: "Not found" }, 404);
  };
}

export function requestToApiRequest(request: IncomingMessage): ApiRequest {
  return {
    method: request.method ?? "GET",
    url: request.url ?? "/"
  };
}

function filtersFromUrl(url: URL): TimelineFilters {
  return {
    platform: (url.searchParams.get("platform") as TimelineFilters["platform"]) || "all",
    accountId: url.searchParams.get("accountId") || undefined,
    query: url.searchParams.get("q") || "",
    from: url.searchParams.get("from") || undefined,
    to: url.searchParams.get("to") || undefined,
    sort: (url.searchParams.get("sort") as TimelineFilters["sort"]) || "newest"
  };
}

function json(body: unknown, status = 200): ApiResponse {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
    body
  };
}

function text(value: string, contentType: string): ApiResponse {
  return {
    status: 200,
    headers: { "content-type": contentType },
    text: value
  };
}
```

- [ ] **Step 4: Implement Node HTTP wrapper**

Create `src/server/api/server.ts`:

```ts
import { createServer } from "node:http";
import type { ApiDeps } from "./router";
import { createApiHandler, requestToApiRequest } from "./router";

export function startApiServer(deps: ApiDeps, port = 4174) {
  const handler = createApiHandler(deps);
  const server = createServer(async (request, response) => {
    try {
      const apiResponse = await handler(requestToApiRequest(request));
      response.statusCode = apiResponse.status;
      for (const [key, value] of Object.entries(apiResponse.headers)) {
        response.setHeader(key, value);
      }
      response.end(
        apiResponse.text ??
          JSON.stringify(apiResponse.body ?? {})
      );
    } catch (error) {
      response.statusCode = 500;
      response.setHeader("content-type", "application/json; charset=utf-8");
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
  });

  server.listen(port, "127.0.0.1");
  return server;
}
```

- [ ] **Step 5: Run API tests**

Run:

```bash
npm test -- src/server/api/server.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/server/api
git commit -m "feat: add timeline api"
```

## Task 7: React Timeline UI

**Files:**
- Create: `src/client/api.ts`
- Create: `src/client/App.tsx`
- Create: `src/client/App.test.tsx`
- Create: `src/client/main.tsx`
- Create: `src/client/styles.css`
- Create: `src/client/components/AccountFilter.tsx`
- Create: `src/client/components/PostCard.tsx`
- Create: `src/client/components/PostDetail.tsx`
- Create: `src/client/components/TimelineToolbar.tsx`

- [ ] **Step 1: Write failing UI tests**

Create `src/client/App.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const accounts = [
  {
    id: "acc_weibo_fixture",
    platform: "weibo",
    sourceId: "fixture-weibo",
    handle: "weibo_fixture",
    displayName: "Weibo Fixture",
    enabled: true,
    scheduleType: "interval",
    scheduleValue: "30",
    createdAt: "2026-05-29T00:00:00.000Z",
    updatedAt: "2026-05-29T00:00:00.000Z"
  }
];

const posts = [
  {
    id: "post_1",
    platform: "weibo",
    accountId: "acc_weibo_fixture",
    sourcePostId: "w1",
    canonicalUrl: "https://weibo.example/w1",
    publishedAt: "2026-05-29T10:00:00.000Z",
    collectedAt: "2026-05-29T10:05:00.000Z",
    authorName: "Weibo Fixture",
    authorHandle: "weibo_fixture",
    text: "A complete timeline item appears here.",
    media: []
  }
];

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.startsWith("/api/accounts")) {
      return new Response(JSON.stringify({ accounts }), { headers: { "content-type": "application/json" } });
    }
    if (url.startsWith("/api/posts")) {
      return new Response(JSON.stringify({ posts }), { headers: { "content-type": "application/json" } });
    }
    if (url.startsWith("/api/runs")) {
      return new Response(JSON.stringify({ runs: [] }), { headers: { "content-type": "application/json" } });
    }
    if (url.startsWith("/api/collect/run")) {
      return new Response(JSON.stringify({ runs: [] }), { headers: { "content-type": "application/json" } });
    }
    return new Response("not found", { status: 404 });
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("renders timeline posts from the API", async () => {
    render(<App />);
    expect(await screen.findByText("A complete timeline item appears here.")).toBeInTheDocument();
    expect(screen.getByText("Weibo Fixture")).toBeInTheDocument();
  });

  it("opens post detail", async () => {
    render(<App />);
    await screen.findByText("A complete timeline item appears here.");
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByText("Original URL")).toBeInTheDocument();
    expect(screen.getByText("https://weibo.example/w1")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run UI tests and verify failure**

Run:

```bash
npm test -- src/client/App.test.tsx
```

Expected: FAIL because client modules do not exist.

- [ ] **Step 3: Implement client API helper**

Create `src/client/api.ts`:

```ts
import type { AccountConfig, CollectionRun, SortOrder, TimelinePost } from "../shared/types";

export type PostQuery = {
  platform: "all" | "weibo" | "x";
  accountId?: string;
  query: string;
  sort: SortOrder;
};

export async function fetchAccounts(): Promise<AccountConfig[]> {
  const data = await getJson<{ accounts: AccountConfig[] }>("/api/accounts");
  return data.accounts;
}

export async function fetchPosts(query: PostQuery): Promise<TimelinePost[]> {
  const params = new URLSearchParams({
    platform: query.platform,
    q: query.query,
    sort: query.sort
  });
  if (query.accountId) params.set("accountId", query.accountId);
  const data = await getJson<{ posts: TimelinePost[] }>(`/api/posts?${params}`);
  return data.posts;
}

export async function fetchRuns(): Promise<CollectionRun[]> {
  const data = await getJson<{ runs: CollectionRun[] }>("/api/runs");
  return data.runs;
}

export async function runCollection(): Promise<CollectionRun[]> {
  const response = await fetch("/api/collect/run", { method: "POST" });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  const data = (await response.json()) as { runs: CollectionRun[] };
  return data.runs;
}

export function exportUrl(format: "html" | "markdown", query: PostQuery): string {
  const params = new URLSearchParams({
    format,
    platform: query.platform,
    q: query.query,
    sort: query.sort
  });
  if (query.accountId) params.set("accountId", query.accountId);
  return `/api/export?${params}`;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}
```

- [ ] **Step 4: Implement client components**

Create `src/client/components/AccountFilter.tsx`:

```tsx
import type { AccountConfig, Platform } from "../../shared/types";

type Props = {
  accounts: AccountConfig[];
  platform: Platform | "all";
  accountId?: string;
  onPlatformChange(platform: Platform | "all"): void;
  onAccountChange(accountId: string | undefined): void;
};

export default function AccountFilter({
  accounts,
  platform,
  accountId,
  onPlatformChange,
  onAccountChange
}: Props) {
  return (
    <aside className="sidebar">
      <div className="label">Platform</div>
      <div className="buttonStack">
        {(["all", "weibo", "x"] as const).map((item) => (
          <button
            className={platform === item ? "filterButton active" : "filterButton"}
            key={item}
            onClick={() => onPlatformChange(item)}
          >
            {item === "all" ? "All" : item.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="label spaced">Accounts</div>
      <div className="buttonStack">
        <button
          className={!accountId ? "filterButton active" : "filterButton"}
          onClick={() => onAccountChange(undefined)}
        >
          All accounts
        </button>
        {accounts.map((account) => (
          <button
            className={accountId === account.id ? "filterButton active" : "filterButton"}
            key={account.id}
            onClick={() => onAccountChange(account.id)}
          >
            {account.displayName}
          </button>
        ))}
      </div>
    </aside>
  );
}
```

Create `src/client/components/TimelineToolbar.tsx`:

```tsx
import type { SortOrder } from "../../shared/types";

type Props = {
  query: string;
  sort: SortOrder;
  loading: boolean;
  onQueryChange(query: string): void;
  onSortChange(sort: SortOrder): void;
  onRefresh(): void;
  markdownUrl: string;
  htmlUrl: string;
};

export default function TimelineToolbar({
  query,
  sort,
  loading,
  onQueryChange,
  onSortChange,
  onRefresh,
  markdownUrl,
  htmlUrl
}: Props) {
  return (
    <div className="toolbar">
      <input
        aria-label="Search"
        placeholder="Search text, accounts, URLs"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      <select aria-label="Sort order" value={sort} onChange={(event) => onSortChange(event.target.value as SortOrder)}>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
      </select>
      <button onClick={onRefresh} disabled={loading}>
        {loading ? "Updating" : "Update now"}
      </button>
      <a className="buttonLink" href={markdownUrl}>Markdown</a>
      <a className="buttonLink" href={htmlUrl}>HTML</a>
    </div>
  );
}
```

Create `src/client/components/PostCard.tsx`:

```tsx
import type { TimelinePost } from "../../shared/types";

type Props = {
  post: TimelinePost;
  onDetails(post: TimelinePost): void;
};

export default function PostCard({ post, onDetails }: Props) {
  const isLong = post.text.length > 220;
  const text = isLong ? `${post.text.slice(0, 220)}...` : post.text;

  return (
    <article className="postCard">
      <div className="postMeta">
        <span>{post.platform.toUpperCase()} · {post.authorName}</span>
        <span>{formatTime(post.publishedAt)} published · {formatTime(post.collectedAt)} collected</span>
      </div>
      <p>{text}</p>
      <div className="postActions">
        {post.media.length > 0 && <span>{post.media.length} media/link item(s)</span>}
        <button onClick={() => onDetails(post)}>Details</button>
      </div>
    </article>
  );
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
```

Create `src/client/components/PostDetail.tsx`:

```tsx
import type { TimelinePost } from "../../shared/types";

type Props = {
  post: TimelinePost;
  onClose(): void;
};

export default function PostDetail({ post, onClose }: Props) {
  return (
    <div className="detailBackdrop" role="dialog" aria-modal="true">
      <section className="detailPanel">
        <div className="detailHeader">
          <h2>{post.authorName}</h2>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="label">Full text</div>
        <p className="fullText">{post.text}</p>
        <dl>
          <dt>Original URL</dt>
          <dd>{post.canonicalUrl ? <a href={post.canonicalUrl}>{post.canonicalUrl}</a> : "Missing"}</dd>
          <dt>Published</dt>
          <dd>{post.publishedAt}</dd>
          <dt>Collected</dt>
          <dd>{post.collectedAt}</dd>
          <dt>Media</dt>
          <dd>
            {post.media.length === 0 ? "None" : (
              <ul>
                {post.media.map((media) => (
                  <li key={`${media.url}-${media.sortOrder}`}>
                    {media.mediaType}: <a href={media.url}>{media.url}</a>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </dl>
      </section>
    </div>
  );
}
```

- [ ] **Step 5: Implement App and entrypoint**

Create `src/client/App.tsx`:

```tsx
import { useEffect, useMemo, useState } from "react";
import type { AccountConfig, Platform, SortOrder, TimelinePost } from "../shared/types";
import { exportUrl, fetchAccounts, fetchPosts, fetchRuns, runCollection } from "./api";
import AccountFilter from "./components/AccountFilter";
import PostCard from "./components/PostCard";
import PostDetail from "./components/PostDetail";
import TimelineToolbar from "./components/TimelineToolbar";
import "./styles.css";

export default function App() {
  const [accounts, setAccounts] = useState<AccountConfig[]>([]);
  const [posts, setPosts] = useState<TimelinePost[]>([]);
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [accountId, setAccountId] = useState<string | undefined>();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortOrder>("newest");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [selectedPost, setSelectedPost] = useState<TimelinePost | undefined>();
  const [lastRun, setLastRun] = useState<string>("No runs yet");

  const postQuery = useMemo(() => ({ platform, accountId, query, sort }), [platform, accountId, query, sort]);

  async function load() {
    setError(undefined);
    const [nextAccounts, nextPosts, runs] = await Promise.all([
      fetchAccounts(),
      fetchPosts(postQuery),
      fetchRuns()
    ]);
    setAccounts(nextAccounts);
    setPosts(nextPosts);
    setLastRun(runs[0]?.finishedAt ?? runs[0]?.startedAt ?? "No runs yet");
  }

  useEffect(() => {
    load().catch((nextError) => setError(nextError instanceof Error ? nextError.message : String(nextError)));
  }, [postQuery]);

  async function refresh() {
    setLoading(true);
    setError(undefined);
    try {
      await runCollection();
      await load();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : String(nextError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="appShell">
      <AccountFilter
        accounts={accounts}
        platform={platform}
        accountId={accountId}
        onPlatformChange={setPlatform}
        onAccountChange={setAccountId}
      />
      <section className="timelinePane">
        <header className="pageHeader">
          <div>
            <h1>Social Timeline</h1>
            <p>Last run: {lastRun}</p>
          </div>
          {error && <p className="error">{error}</p>}
        </header>
        <TimelineToolbar
          query={query}
          sort={sort}
          loading={loading}
          onQueryChange={setQuery}
          onSortChange={setSort}
          onRefresh={refresh}
          markdownUrl={exportUrl("markdown", postQuery)}
          htmlUrl={exportUrl("html", postQuery)}
        />
        <div className="timelineList">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} onDetails={setSelectedPost} />
          ))}
          {posts.length === 0 && <p className="empty">No posts match the current filters.</p>}
        </div>
      </section>
      {selectedPost && <PostDetail post={selectedPost} onClose={() => setSelectedPost(undefined)} />}
    </main>
  );
}
```

Create `src/client/main.tsx`:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 6: Add CSS**

Create `src/client/styles.css`:

```css
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #f6f7f9;
  color: #17202a;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
button, input, select, a.buttonLink {
  border: 1px solid #d9e0e8;
  border-radius: 6px;
  background: #fff;
  color: #17202a;
  font: inherit;
  padding: 9px 10px;
}
button, a.buttonLink { cursor: pointer; text-decoration: none; }
button:disabled { cursor: wait; opacity: 0.6; }
.appShell {
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  min-height: 100vh;
}
.sidebar {
  border-right: 1px solid #d9e0e8;
  background: #fff;
  padding: 20px;
}
.label {
  color: #728093;
  font-size: 12px;
  margin-bottom: 8px;
  text-transform: uppercase;
}
.spaced { margin-top: 22px; }
.buttonStack { display: grid; gap: 8px; }
.filterButton { text-align: left; }
.filterButton.active { border-color: #2764d8; background: #eef4ff; }
.timelinePane { min-width: 0; padding: 24px; }
.pageHeader {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.pageHeader h1 { margin: 0; font-size: 26px; }
.pageHeader p { margin: 6px 0 0; color: #667386; }
.error { color: #b42318; }
.toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px auto auto auto;
  gap: 10px;
  margin-bottom: 14px;
}
.timelineList { display: grid; gap: 12px; }
.postCard {
  background: #fff;
  border: 1px solid #d9e0e8;
  border-radius: 8px;
  padding: 14px;
}
.postMeta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: #667386;
  font-size: 13px;
}
.postCard p { line-height: 1.6; }
.postActions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.empty {
  border: 1px dashed #c8d1dc;
  border-radius: 8px;
  padding: 24px;
  color: #667386;
}
.detailBackdrop {
  position: fixed;
  inset: 0;
  background: rgba(16, 24, 40, 0.35);
  display: flex;
  justify-content: flex-end;
}
.detailPanel {
  width: min(620px, 100%);
  background: #fff;
  padding: 24px;
  overflow: auto;
}
.detailHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.fullText { white-space: pre-wrap; line-height: 1.65; }
dt { color: #728093; font-size: 12px; margin-top: 14px; text-transform: uppercase; }
dd { margin: 4px 0 0; word-break: break-word; }
@media (max-width: 860px) {
  .appShell { grid-template-columns: 1fr; }
  .sidebar { border-right: 0; border-bottom: 1px solid #d9e0e8; }
  .toolbar { grid-template-columns: 1fr; }
  .postMeta, .pageHeader, .postActions { display: grid; }
}
```

- [ ] **Step 7: Run UI tests**

Run:

```bash
npm test -- src/client/App.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/client
git commit -m "feat: add timeline ui"
```

## Task 8: Scheduler, Seed, And Runtime Entrypoint

**Files:**
- Create: `src/server/scheduler/scheduler.ts`
- Create: `src/server/scheduler/scheduler.test.ts`
- Create: `src/server/seed.ts`
- Create: `src/server/main.ts`

- [ ] **Step 1: Write failing scheduler tests**

Create `src/server/scheduler/scheduler.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureRegistry } from "../collectors/fixtureCollector";
import { createDatabase, type AppDatabase } from "../db/database";
import { listPosts, seedDefaultAccounts } from "../db/repositories";
import { ensureSchema } from "../db/schema";
import { runDueAccountsOnce } from "./scheduler";

let db: AppDatabase;

beforeEach(() => {
  db = createDatabase(":memory:");
  ensureSchema(db);
  seedDefaultAccounts(db);
});

afterEach(() => {
  vi.useRealTimers();
  db.close();
});

describe("scheduler", () => {
  it("runs accounts with no previous successful run", async () => {
    const runs = await runDueAccountsOnce(db, createFixtureRegistry(), new Date("2026-05-29T12:00:00.000Z"));
    expect(runs).toHaveLength(2);
    expect(listPosts(db, { platform: "all", query: "", sort: "newest" }).length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run scheduler tests and verify failure**

Run:

```bash
npm test -- src/server/scheduler/scheduler.test.ts
```

Expected: FAIL because scheduler module does not exist.

- [ ] **Step 3: Implement scheduler**

Create `src/server/scheduler/scheduler.ts`:

```ts
import { isDueForRun } from "../../shared/schedule";
import type { CollectionRun } from "../../shared/types";
import type { CollectorRegistry } from "../collectors/types";
import { collectAccount } from "../collection/collectionService";
import type { AppDatabase } from "../db/database";
import { latestSuccessfulRunForAccount, listAccounts } from "../db/repositories";

export async function runDueAccountsOnce(
  db: AppDatabase,
  registry: CollectorRegistry,
  now = new Date()
): Promise<CollectionRun[]> {
  const runs: CollectionRun[] = [];
  for (const account of listAccounts(db)) {
    const latest = latestSuccessfulRunForAccount(db, account.id);
    if (isDueForRun({ account, latestFinishedAt: latest?.finishedAt, now })) {
      runs.push(await collectAccount(db, registry, account));
    }
  }
  return runs;
}

export function startScheduler(db: AppDatabase, registry: CollectorRegistry, intervalMs = 60_000) {
  const timer = setInterval(() => {
    runDueAccountsOnce(db, registry).catch((error) => {
      console.error("Scheduled collection failed", error);
    });
  }, intervalMs);

  return {
    stop() {
      clearInterval(timer);
    }
  };
}
```

- [ ] **Step 4: Implement seed and server main**

Create `src/server/seed.ts`:

```ts
import type { AppDatabase } from "./db/database";
import { seedDefaultAccounts } from "./db/repositories";

export function seedDevelopmentData(db: AppDatabase): void {
  seedDefaultAccounts(db);
}
```

Create `src/server/main.ts`:

```ts
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createFixtureRegistry } from "./collectors/fixtureCollector";
import { createDatabase } from "./db/database";
import { ensureSchema } from "./db/schema";
import { seedDevelopmentData } from "./seed";
import { startApiServer } from "./api/server";
import { startScheduler } from "./scheduler/scheduler";

const databasePath = resolve("data/social-timeline.sqlite");
mkdirSync(dirname(databasePath), { recursive: true });

const db = createDatabase(databasePath);
ensureSchema(db);
seedDevelopmentData(db);

const registry = createFixtureRegistry();
const server = startApiServer({ db, registry }, 4174);
const scheduler = startScheduler(db, registry);

console.log("API server running at http://127.0.0.1:4174");

function shutdown() {
  scheduler.stop();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
```

- [ ] **Step 5: Run scheduler tests**

Run:

```bash
npm test -- src/server/scheduler/scheduler.test.ts
```

Expected: PASS.

- [ ] **Step 6: Run all tests and typecheck**

Run:

```bash
npm test
npm run typecheck
```

Expected: PASS for all tests and typecheck.

- [ ] **Step 7: Commit**

```bash
git add src/server/scheduler src/server/seed.ts src/server/main.ts
git commit -m "feat: add scheduler and runtime entrypoint"
```

## Task 9: Build Verification And Browser QA

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Create README with local usage**

Create `README.md`:

````md
# Social Timeline Collector

Local-first prototype for collecting selected public Weibo/X-style account updates into a chronological timeline.

## Current milestone

This version uses fixture collectors to prove the product path:

- account configuration
- scheduled and manual collection
- SQLite persistence and dedupe
- timeline filters
- detail view with full captured text
- HTML and Markdown export

Live Weibo/X collection is intentionally behind the collector adapter interface and requires a separate data-source decision.

## Run locally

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
````

- [ ] **Step 2: Run complete verification**

Run:

```bash
npm test
npm run typecheck
npm run build
```

Expected: all commands exit successfully.

- [ ] **Step 3: Start the local app**

Run:

```bash
npm run dev
```

Expected:

- API logs `API server running at http://127.0.0.1:4174`.
- Vite prints a local URL, usually `http://127.0.0.1:5173`.

- [ ] **Step 4: Browser QA**

Open the local Vite URL and verify:

- The timeline loads fixture posts.
- Platform filter changes visible posts.
- Search narrows visible posts.
- Sort toggles newest/oldest order.
- `Update now` runs without an error message.
- `Details` opens the full-text panel.
- Markdown and HTML export links return full content.

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs: add local timeline usage"
```

## Task 10: Final Review For The Milestone

**Files:**
- Modify only if verification uncovers defects.

- [ ] **Step 1: Check git status**

Run:

```bash
git status --short
```

Expected: no unstaged or uncommitted files except local runtime files ignored by `.gitignore`.

- [ ] **Step 2: Review implemented scope against the design**

Confirm each item is true:

- Accounts exist in SQLite.
- Scheduler can decide due accounts.
- Manual update uses the same collection service as scheduler runs.
- Posts dedupe by source ID or canonical URL.
- Timeline shows platform, account, publish time, collection time, text, and media count.
- Detail view preserves full text and original URL.
- Exports include full text and media links.
- Live collectors are explicitly not configured in this milestone and fail with a structured message if selected.

- [ ] **Step 3: Produce milestone summary**

Write a concise final note containing:

- Commands run and whether they passed.
- Local URL used for QA.
- Known limitation: fixture collectors only.
- Next recommended plan: choose approved Weibo/X data source and implement live adapters.
