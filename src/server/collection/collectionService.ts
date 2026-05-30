import type { AccountConfig, CollectionRun } from "../../shared/types";
import type { CollectorRegistry } from "../collectors/types";
import type { AppDatabase } from "../db/database";
import {
  createCollectionRun,
  finishCollectionRun,
  inTransaction,
  latestSuccessfulRunForAccount,
  listAccounts,
  listRecentRuns,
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

    inTransaction(db, () => {
      for (const item of items) {
        const result = upsertPost(db, normalizeCollectedItem(account, item));
        if (result.inserted) {
          itemsInserted += 1;
        } else {
          itemsUpdated += 1;
        }
      }
    });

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

  return findRun(db, run.id) ?? run;
}

function findRun(db: AppDatabase, runId: string): CollectionRun | undefined {
  return listRecentRuns(db).find((run) => run.id === runId);
}
