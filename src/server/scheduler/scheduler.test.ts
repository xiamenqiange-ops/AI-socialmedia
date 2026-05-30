import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase, type AppDatabase } from "../db/database";
import { ensureSchema } from "../db/schema";
import {
  createCollectionRun,
  finishCollectionRun,
  latestSuccessfulRunForAccount,
  listAccounts,
  seedDefaultAccounts
} from "../db/repositories";
import { runDueAccountsOnce, startScheduler } from "./scheduler";
import type { CollectorRegistry, CollectedItem } from "../collectors/types";
import type { Platform } from "../../shared/types";

let db: AppDatabase;

beforeEach(() => {
  db = createDatabase(":memory:");
  ensureSchema(db);
  seedDefaultAccounts(db);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  db.close();
});

describe("scheduler", () => {
  it("collects enabled accounts that have no successful run yet", async () => {
    const registry = createCountingRegistry();

    const runs = await runDueAccountsOnce(db, registry, new Date("2026-05-29T10:00:00.000Z"));

    expect(runs).toHaveLength(2);
    expect(registry.calls.map((call) => call.accountId).sort()).toEqual([
      "acc_weibo_fixture",
      "acc_x_fixture"
    ]);
  });

  it("skips accounts until their latest successful run is due", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
    const registry = createCountingRegistry();
    const accounts = listAccounts(db);
    const recentRun = createCollectionRun(db, accounts[0].id);
    finishCollectionRun(db, recentRun.id, {
      status: "success",
      itemsSeen: 0,
      itemsInserted: 0,
      itemsUpdated: 0
    });

    const runs = await runDueAccountsOnce(db, registry, new Date("2026-05-29T10:29:00.000Z"));

    expect(runs.map((run) => run.accountId)).toEqual([accounts[1].id]);
    expect(latestSuccessfulRunForAccount(db, accounts[0].id)?.id).toBe(recentRun.id);
  });

  it("continues collecting later accounts when one account has an invalid schedule", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-29T10:00:00.000Z"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const registry = createCountingRegistry();
    db.prepare("update accounts set schedule_value = ? where id = ?").run("not-a-number", "acc_weibo_fixture");
    const previousRun = createCollectionRun(db, "acc_weibo_fixture");
    finishCollectionRun(db, previousRun.id, {
      status: "success",
      itemsSeen: 0,
      itemsInserted: 0,
      itemsUpdated: 0
    });

    const runs = await runDueAccountsOnce(db, registry, new Date("2026-05-29T10:00:00.000Z"));

    expect(runs.map((run) => run.accountId)).toEqual(["acc_x_fixture"]);
    expect(registry.calls.map((call) => call.accountId)).toEqual(["acc_x_fixture"]);
    expect(consoleError).toHaveBeenCalledWith(
      "Scheduled account check failed",
      "acc_weibo_fixture",
      expect.any(Error)
    );
  });

  it("stops the periodic scheduler", async () => {
    vi.useFakeTimers();
    const registry = createCountingRegistry();

    const scheduler = startScheduler(db, registry, 1_000);
    await vi.advanceTimersByTimeAsync(1_000);
    await scheduler.stop();
    await vi.advanceTimersByTimeAsync(3_000);

    expect(registry.calls).toHaveLength(2);
  });

  it("does not overlap scheduled runs and waits for the active run on stop", async () => {
    vi.useFakeTimers();
    const registry = createDeferredRegistry();
    const scheduler = startScheduler(db, registry, 1_000);

    await vi.advanceTimersByTimeAsync(1_000);
    await vi.advanceTimersByTimeAsync(3_000);

    expect(registry.calls).toEqual(["acc_weibo_fixture"]);

    const stopped = scheduler.stop();
    expect(stopped).toBeInstanceOf(Promise);
    let stoppedSettled = false;
    void stopped.then(() => {
      stoppedSettled = true;
    });
    await Promise.resolve();
    expect(stoppedSettled).toBe(false);

    registry.resolveNext([]);
    await stopped;

    expect(stoppedSettled).toBe(true);
    expect(registry.calls).toEqual(["acc_weibo_fixture", "acc_x_fixture"]);
  });

  it("logs scheduled collection errors", async () => {
    vi.useFakeTimers();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const registry = createCountingRegistry();
    const failingDb = {
      prepare() {
        throw new Error("database unavailable");
      }
    } as never;

    const scheduler = startScheduler(failingDb, registry, 1_000);
    await vi.advanceTimersByTimeAsync(1_000);
    await scheduler.stop();

    expect(consoleError).toHaveBeenCalledWith("Scheduled collection failed", expect.any(Error));
  });
});

function createCountingRegistry(): CollectorRegistry & { calls: { accountId: string; platform: Platform }[] } {
  const calls: { accountId: string; platform: Platform }[] = [];
  const collect = (platform: Platform) => async ({ account }: { account: { id: string } }) => {
    calls.push({ accountId: account.id, platform });
    return [
      {
        sourceId: `${account.id}-post`,
        canonicalUrl: `https://example.com/${account.id}-post`,
        publishedAt: new Date("2026-05-29T09:00:00.000Z"),
        text: `${account.id} collected`,
        media: [],
        raw: { fixture: true }
      }
    ] satisfies CollectedItem[];
  };

  return {
    calls,
    weibo: { platform: "weibo", collect: collect("weibo") },
    x: { platform: "x", collect: collect("x") }
  };
}

function createDeferredRegistry(): CollectorRegistry & {
  calls: string[];
  resolveNext(items: CollectedItem[]): void;
} {
  const calls: string[] = [];
  const resolvers: ((items: CollectedItem[]) => void)[] = [];
  let deferred = false;
  const collect = async ({ account }: { account: { id: string } }) => {
    calls.push(account.id);
    if (deferred) return [];
    deferred = true;
    return new Promise<CollectedItem[]>((resolve) => {
      resolvers.push(resolve);
    });
  };

  return {
    calls,
    resolveNext(items: CollectedItem[]) {
      const resolve = resolvers.shift();
      if (!resolve) throw new Error("No pending collection");
      resolve(items);
    },
    weibo: { platform: "weibo", collect },
    x: { platform: "x", collect }
  };
}
