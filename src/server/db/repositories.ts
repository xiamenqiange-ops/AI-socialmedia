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

  return inTransaction(db, () => {
    if (existing) {
      db.prepare(`
        update posts
           set account_id = ?, source_post_id = ?, canonical_url = ?, published_at = ?,
               collected_at = ?, author_name = ?, author_handle = ?, text = ?,
               quote_text = ?, quote_url = ?, repost_url = ?, raw_json = ?, updated_at = ?
         where id = ?
      `).run(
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
  });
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
      .prepare("select id from posts where platform = ? and canonical_url = ? and source_post_id is null")
      .get(platform, canonicalUrl);
    if (row) return row as { id: string };
  }
  return undefined;
}

export function inTransaction<T>(db: AppDatabase, callback: () => T): T {
  const savepoint = `sp_${crypto.randomUUID().replaceAll("-", "")}`;
  db.exec(`savepoint ${savepoint}`);
  try {
    const result = callback();
    db.exec(`release savepoint ${savepoint}`);
    return result;
  } catch (error) {
    db.exec(`rollback to savepoint ${savepoint}`);
    db.exec(`release savepoint ${savepoint}`);
    throw error;
  }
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
