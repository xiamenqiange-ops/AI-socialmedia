import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectorRegistry } from "../collectors/types";
import { createFixtureRegistry } from "../collectors/fixtureCollector";
import { createUnsupportedLiveCollector } from "../collectors/unsupportedLiveCollector";
import { createDatabase, type AppDatabase } from "../db/database";
import { ensureSchema } from "../db/schema";
import { listAccounts, listPosts, listRecentRuns, seedDefaultAccounts } from "../db/repositories";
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

    expect(result).toMatchObject({
      accountId: account.id,
      status: "success",
      itemsSeen: 2,
      itemsInserted: 2,
      itemsUpdated: 0
    });
    expect(result.finishedAt).toBeDefined();

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(posts).toHaveLength(2);
    expect(posts.map((post) => post.sourcePostId).sort()).toEqual(["fixture-weibo-1", "fixture-weibo-2"]);
    expect(posts[0]).toMatchObject({
      platform: "weibo",
      authorName: "Weibo Fixture",
      authorHandle: "weibo_fixture"
    });
  });

  it("passes the latest successful run time as since on repeated fixture runs", async () => {
    const registry = createFixtureRegistry();
    const weiboCollect = vi.spyOn(registry.weibo, "collect");
    const xCollect = vi.spyOn(registry.x, "collect");

    const first = await collectAllAccounts(db, registry);
    const second = await collectAllAccounts(db, registry);

    expect(first).toHaveLength(2);
    expect(first.every((run) => run.status === "success")).toBe(true);
    expect(second).toHaveLength(2);
    expect(second.every((run) => run.status === "success")).toBe(true);
    expect(weiboCollect).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ since: undefined, limit: 50 })
    );
    expect(xCollect).toHaveBeenNthCalledWith(1, expect.objectContaining({ since: undefined, limit: 50 }));
    expect(weiboCollect).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ since: new Date(first.find((run) => run.accountId === "acc_weibo_fixture")?.finishedAt ?? "") })
    );
    expect(xCollect).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ since: new Date(first.find((run) => run.accountId === "acc_x_fixture")?.finishedAt ?? "") })
    );

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    const uniqueKeys = new Set(posts.map((post) => `${post.platform}:${post.sourcePostId}`));
    expect(posts).toHaveLength(4);
    expect(uniqueKeys.size).toBe(posts.length);
  });

  it("updates existing posts when an adapter returns duplicate source ids across runs", async () => {
    const account = listAccounts(db).find((item) => item.platform === "weibo");
    if (!account) throw new Error("Missing fixture account");
    const registry = createDuplicateWeiboRegistry();

    const first = await collectAccount(db, registry, account);
    const second = await collectAccount(db, registry, account);

    expect(first).toMatchObject({
      status: "success",
      itemsSeen: 1,
      itemsInserted: 1,
      itemsUpdated: 0
    });
    expect(second).toMatchObject({
      status: "success",
      itemsSeen: 1,
      itemsInserted: 0,
      itemsUpdated: 1
    });

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      sourcePostId: "duplicate-weibo-1",
      text: "Duplicate payload 2"
    });
  });

  it("updates existing posts when an adapter returns duplicate canonical-only urls across runs", async () => {
    const account = listAccounts(db).find((item) => item.platform === "weibo");
    if (!account) throw new Error("Missing fixture account");
    const registry = createCanonicalOnlyWeiboRegistry();

    const first = await collectAccount(db, registry, account);
    const second = await collectAccount(db, registry, account);

    expect(first).toMatchObject({
      status: "success",
      itemsSeen: 1,
      itemsInserted: 1,
      itemsUpdated: 0
    });
    expect(second).toMatchObject({
      status: "success",
      itemsSeen: 1,
      itemsInserted: 0,
      itemsUpdated: 1
    });

    const posts = listPosts(db, { platform: "all", query: "", sort: "newest" });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      canonicalUrl: "https://weibo.example/canonical-only",
      sourcePostId: undefined,
      text: "Canonical-only payload 2"
    });
  });

  it("skips disabled accounts when collecting all accounts", async () => {
    db.prepare("update accounts set enabled = 0 where platform = ?").run("x");

    const runs = await collectAllAccounts(db, createFixtureRegistry());

    expect(runs).toHaveLength(1);
    expect(runs[0].accountId).toBe("acc_weibo_fixture");
    expect(listPosts(db, { platform: "all", query: "", sort: "newest" })).toHaveLength(2);
  });

  it("records error runs when the adapter fails", async () => {
    const account = listAccounts(db).find((item) => item.platform === "weibo");
    if (!account) throw new Error("Missing fixture account");

    const result = await collectAccount(
      db,
      {
        weibo: createUnsupportedLiveCollector("weibo"),
        x: createFixtureRegistry().x
      },
      account
    );

    expect(result).toMatchObject({
      accountId: account.id,
      status: "error",
      itemsSeen: 0,
      itemsInserted: 0,
      itemsUpdated: 0
    });
    expect(result.errorMessage).toContain("Live weibo collection is not configured");
    expect(listRecentRuns(db)[0]).toMatchObject({
      id: result.id,
      status: "error",
      errorMessage: result.errorMessage
    });
  });

  it("rolls back account item persistence when a collected item has no identity", async () => {
    const account = listAccounts(db).find((item) => item.platform === "weibo");
    if (!account) throw new Error("Missing fixture account");

    const result = await collectAccount(db, createIdentitylessWeiboRegistry(), account);

    expect(result).toMatchObject({
      accountId: account.id,
      status: "error",
      itemsSeen: 0,
      itemsInserted: 0,
      itemsUpdated: 0
    });
    expect(result.errorMessage).toContain("Collected item must include sourceId or canonicalUrl");
    expect(listRecentRuns(db)[0]).toMatchObject({
      id: result.id,
      status: "error",
      errorMessage: result.errorMessage
    });
    expect(listPosts(db, { platform: "all", query: "", sort: "newest" })).toHaveLength(0);
  });
});

function createDuplicateWeiboRegistry(): CollectorRegistry {
  let collectCount = 0;
  return {
    weibo: {
      platform: "weibo",
      async collect() {
        collectCount += 1;
        return [
          {
            sourceId: "duplicate-weibo-1",
            canonicalUrl: "https://weibo.example/duplicate-weibo-1",
            publishedAt: new Date("2026-05-29T09:20:00.000Z"),
            authorName: "Duplicate Fixture",
            authorHandle: "duplicate_fixture",
            text: `Duplicate payload ${collectCount}`,
            media: [],
            raw: { fixture: true, id: "duplicate-weibo-1", collectCount }
          }
        ];
      }
    },
    x: createFixtureRegistry().x
  };
}

function createCanonicalOnlyWeiboRegistry(): CollectorRegistry {
  let collectCount = 0;
  return {
    weibo: {
      platform: "weibo",
      async collect() {
        collectCount += 1;
        return [
          {
            canonicalUrl: "https://weibo.example/canonical-only",
            publishedAt: new Date("2026-05-29T09:20:00.000Z"),
            authorName: "Canonical Fixture",
            authorHandle: "canonical_fixture",
            text: `Canonical-only payload ${collectCount}`,
            media: [],
            raw: { fixture: true, canonicalOnly: true, collectCount }
          }
        ];
      }
    },
    x: createFixtureRegistry().x
  };
}

function createIdentitylessWeiboRegistry(): CollectorRegistry {
  return {
    weibo: {
      platform: "weibo",
      async collect() {
        return [
          {
            sourceId: "valid-before-failure",
            canonicalUrl: "https://weibo.example/valid-before-failure",
            publishedAt: new Date("2026-05-29T09:20:00.000Z"),
            authorName: "Rollback Fixture",
            authorHandle: "rollback_fixture",
            text: "This should be rolled back",
            media: [],
            raw: { fixture: true, id: "valid-before-failure" }
          },
          {
            publishedAt: new Date("2026-05-29T09:21:00.000Z"),
            authorName: "Rollback Fixture",
            authorHandle: "rollback_fixture",
            text: "Identity-less item",
            media: [],
            raw: { fixture: true, missingIdentity: true }
          }
        ];
      }
    },
    x: createFixtureRegistry().x
  };
}
