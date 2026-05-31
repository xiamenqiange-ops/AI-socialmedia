import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type AppDatabase } from "./database";
import { ensureSchema } from "./schema";
import {
  createCollectionRun,
  finishCollectionRun,
  getPostById,
  latestSuccessfulRunForAccount,
  listAccounts,
  listPosts,
  listRecentRuns,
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
  it("rejects collection runs for missing accounts", () => {
    expect(() =>
      db
        .prepare(
          `
            insert into collection_runs (
              id, account_id, started_at, status, items_seen, items_inserted, items_updated
            ) values (?, ?, ?, ?, ?, ?, ?)
          `
        )
        .run("run_orphan", "missing", "2026-05-29T10:00:00.000Z", "running", 0, 0, 0)
    ).toThrow();
  });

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

  it("upserts posts by platform and canonical url when source post id is absent", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];

    const first = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      canonicalUrl: "https://example.com/canonical",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Canonical initial",
      rawJson: JSON.stringify({ version: 1 }),
      media: []
    });

    const second = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      canonicalUrl: "https://example.com/canonical",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:10:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Canonical updated",
      rawJson: JSON.stringify({ version: 2 }),
      media: []
    });

    expect(first.inserted).toBe(true);
    expect(second).toEqual({ id: first.id, inserted: false });
    expect(listPosts(db, { platform: "all", query: "", sort: "newest" })).toHaveLength(1);
  });

  it("upserts a canonical-only post when source post id appears later", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];

    const first = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      canonicalUrl: "https://example.com/canonical-later-source",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Canonical only",
      rawJson: JSON.stringify({ version: 1 }),
      media: [{ mediaType: "image", url: "https://example.com/old.jpg", sortOrder: 0 }]
    });

    const second = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-later",
      canonicalUrl: "https://example.com/canonical-later-source",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:10:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Canonical upgraded",
      rawJson: JSON.stringify({ version: 2 }),
      media: [{ mediaType: "link", url: "https://example.com/new-story", sortOrder: 0 }]
    });

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(second).toEqual({ id: first.id, inserted: false });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      id: first.id,
      sourcePostId: "source-later",
      text: "Canonical upgraded",
      media: [{ mediaType: "link", url: "https://example.com/new-story" }]
    });
  });

  it("dedupes by canonical url even when source post ids differ", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];

    upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-1",
      canonicalUrl: "https://example.com/shared",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "First source",
      rawJson: "{}",
      media: []
    });

    const second = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-2",
      canonicalUrl: "https://example.com/shared",
      publishedAt: "2026-05-29T11:00:00.000Z",
      collectedAt: "2026-05-29T11:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Second source",
      rawJson: "{}",
      media: []
    });

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(second.inserted).toBe(false);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      id: second.id,
      sourcePostId: "source-2",
      text: "Second source"
    });
  });

  it("dedupes source-id-less posts against canonical urls with source post ids", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];

    upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-1",
      canonicalUrl: "https://example.com/shared",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Existing source",
      rawJson: "{}",
      media: []
    });

    const second = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      canonicalUrl: "https://example.com/shared",
      publishedAt: "2026-05-29T11:00:00.000Z",
      collectedAt: "2026-05-29T11:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "No source id",
      rawJson: "{}",
      media: []
    });

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(second.inserted).toBe(false);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      id: second.id,
      sourcePostId: undefined,
      text: "No source id"
    });
  });

  it("gets posts by id with camelCase fields", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];
    const result = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-detail",
      canonicalUrl: "https://example.com/detail",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Detail text",
      quoteText: "Quoted",
      quoteUrl: "https://example.com/quote",
      repostUrl: "https://example.com/repost",
      rawJson: "{}",
      media: [{ mediaType: "image", url: "https://example.com/detail.jpg", altText: "Detail", sortOrder: 0 }]
    });

    expect(getPostById(db, result.id)).toMatchObject({
      id: result.id,
      accountId: account.id,
      sourcePostId: "source-detail",
      canonicalUrl: "https://example.com/detail",
      quoteText: "Quoted",
      media: [{ mediaType: "image", altText: "Detail" }]
    });
  });

  it("rolls back post and media updates when media replacement fails", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];
    const result = upsertPost(db, {
      platform: account.platform,
      accountId: account.id,
      sourcePostId: "source-rollback",
      canonicalUrl: "https://example.com/rollback",
      publishedAt: "2026-05-29T10:00:00.000Z",
      collectedAt: "2026-05-29T10:05:00.000Z",
      authorName: account.displayName,
      authorHandle: account.handle,
      text: "Original text",
      rawJson: "{}",
      media: [{ mediaType: "image", url: "https://example.com/original.jpg", sortOrder: 0 }]
    });

    expect(() =>
      upsertPost(db, {
        platform: account.platform,
        accountId: account.id,
        sourcePostId: "source-rollback",
        canonicalUrl: "https://example.com/rollback",
        publishedAt: "2026-05-29T10:00:00.000Z",
        collectedAt: "2026-05-29T10:10:00.000Z",
        authorName: account.displayName,
        authorHandle: account.handle,
        text: "Updated text",
        rawJson: "{}",
        media: [{ mediaType: "image", sortOrder: 0 } as unknown as { mediaType: "image"; url: string; sortOrder: number }]
      })
    ).toThrow();

    expect(getPostById(db, result.id)).toMatchObject({
      text: "Original text",
      media: [{ mediaType: "image", url: "https://example.com/original.jpg" }]
    });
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

  it("lists recent runs and latest successful run for an account", () => {
    seedDefaultAccounts(db);
    const account = listAccounts(db)[0];
    const failedRun = createCollectionRun(db, account.id);
    finishCollectionRun(db, failedRun.id, {
      status: "error",
      itemsSeen: 1,
      itemsInserted: 0,
      itemsUpdated: 0,
      errorMessage: "Failed"
    });
    const successfulRun = createCollectionRun(db, account.id);
    finishCollectionRun(db, successfulRun.id, {
      status: "success",
      itemsSeen: 2,
      itemsInserted: 2,
      itemsUpdated: 0
    });

    expect(listRecentRuns(db).map((run) => run.id)).toContain(successfulRun.id);
    expect(latestSuccessfulRunForAccount(db, account.id)).toMatchObject({
      id: successfulRun.id,
      accountId: account.id,
      status: "success",
      itemsSeen: 2
    });
  });
});
