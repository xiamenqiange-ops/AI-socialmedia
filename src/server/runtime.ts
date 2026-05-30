import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { startApiServer } from "./api/server";
import { createFixtureRegistry } from "./collectors/fixtureCollector";
import type { CollectorRegistry } from "./collectors/types";
import { createDatabase, type AppDatabase } from "./db/database";
import { ensureSchema } from "./db/schema";
import { seedDevelopmentData } from "./seed";
import { startScheduler, type SchedulerHandle } from "./scheduler/scheduler";

type RuntimeOptions = {
  apiPort?: number;
  dataDir?: string;
  mkdir?: typeof mkdirSync;
  createDatabase?: typeof createDatabase;
  ensureSchema?: typeof ensureSchema;
  seedDevelopmentData?: typeof seedDevelopmentData;
  createRegistry?: () => CollectorRegistry;
  startApiServer?: typeof startApiServer;
  startScheduler?: typeof startScheduler;
  log?: typeof console.log;
  error?: typeof console.error;
  exit?: (code: number) => void;
};

export type RuntimeHandle = {
  apiServer: Server;
  db: AppDatabase;
  scheduler?: SchedulerHandle;
};

export function startRuntime(options: RuntimeOptions = {}): RuntimeHandle {
  const apiPort = options.apiPort ?? 4174;
  const dataDir = options.dataDir ?? "data";
  const makeDir = options.mkdir ?? mkdirSync;
  const openDatabase = options.createDatabase ?? createDatabase;
  const applySchema = options.ensureSchema ?? ensureSchema;
  const seedData = options.seedDevelopmentData ?? seedDevelopmentData;
  const makeRegistry = options.createRegistry ?? createFixtureRegistry;
  const startServer = options.startApiServer ?? startApiServer;
  const startDueScheduler = options.startScheduler ?? startScheduler;
  const log = options.log ?? console.log;
  const logError = options.error ?? console.error;
  const exit = options.exit ?? ((code: number) => process.exit(code));

  makeDir(dataDir, { recursive: true });

  const db = openDatabase(join(dataDir, "social-timeline.sqlite"));
  applySchema(db);
  seedData(db);

  const registry = makeRegistry();
  const apiServer = startServer({ db, registry }, apiPort);
  const runtime: RuntimeHandle = { apiServer, db };

  apiServer.once("listening", () => {
    log(`Social timeline API listening at http://127.0.0.1:${apiPort}`);
    runtime.scheduler = startDueScheduler(db, registry);
  });

  apiServer.once("error", (error) => {
    logError("API server failed", error);
    if (runtime.scheduler) {
      void shutdownRuntime(runtime, "API server error", { exitCode: 1, log, error: logError, exit });
      return;
    }
    db.close();
    exit(1);
  });

  return runtime;
}

export async function shutdownRuntime(
  runtime: RuntimeHandle,
  reason: string,
  options: Pick<RuntimeOptions, "log" | "error" | "exit"> & { exitCode?: number } = {}
): Promise<void> {
  const log = options.log ?? console.log;
  const logError = options.error ?? console.error;
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const exitCode = options.exitCode ?? 0;

  log(`Received ${reason}; shutting down`);
  await runtime.scheduler?.stop();

  await new Promise<void>((resolve, reject) => {
    runtime.apiServer.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  }).catch((error: unknown) => {
    logError("API server close failed", error);
  });

  runtime.db.close();
  exit(exitCode);
}
