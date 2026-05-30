import { isDueForRun } from "../../shared/schedule";
import type { CollectionRun } from "../../shared/types";
import { collectAccount } from "../collection/collectionService";
import type { CollectorRegistry } from "../collectors/types";
import type { AppDatabase } from "../db/database";
import { latestSuccessfulRunForAccount, listAccounts } from "../db/repositories";

export type SchedulerHandle = {
  stop(): Promise<void>;
};

export async function runDueAccountsOnce(
  db: AppDatabase,
  registry: CollectorRegistry,
  now = new Date()
): Promise<CollectionRun[]> {
  const runs: CollectionRun[] = [];

  for (const account of listAccounts(db)) {
    try {
      const latestRun = latestSuccessfulRunForAccount(db, account.id);
      const latestFinishedAt = latestRun?.finishedAt;

      if (!isDueForRun({ account, latestFinishedAt, now })) continue;

      runs.push(await collectAccount(db, registry, account));
    } catch (error) {
      console.error("Scheduled account check failed", account.id, error);
    }
  }

  return runs;
}

export function startScheduler(
  db: AppDatabase,
  registry: CollectorRegistry,
  intervalMs = 60_000
): SchedulerHandle {
  let activeRun: Promise<void> | undefined;

  function tick(): void {
    if (activeRun) return;
    activeRun = (async () => {
      try {
        await runDueAccountsOnce(db, registry);
      } catch (error: unknown) {
        console.error("Scheduled collection failed", error);
      } finally {
        activeRun = undefined;
      }
    })();
  }

  const interval = setInterval(() => {
    tick();
  }, intervalMs);

  return {
    async stop() {
      clearInterval(interval);
      await activeRun;
    }
  };
}
