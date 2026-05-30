import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AppDatabase } from "./db/database";
import type { CollectorRegistry } from "./collectors/types";
import { startRuntime } from "./runtime";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runtime", () => {
  it("starts the scheduler only after the API server is listening", () => {
    const apiServer = createFakeServer();
    const deps = createRuntimeDeps(apiServer);

    startRuntime(deps);

    expect(deps.startScheduler).not.toHaveBeenCalled();

    apiServer.emit("listening");

    expect(deps.startScheduler).toHaveBeenCalledTimes(1);
  });

  it("closes the database and exits non-zero when API startup fails", () => {
    const apiServer = createFakeServer();
    const deps = createRuntimeDeps(apiServer);

    startRuntime(deps);
    apiServer.emit("error", new Error("EADDRINUSE"));

    expect(deps.startScheduler).not.toHaveBeenCalled();
    expect(deps.db.close).toHaveBeenCalledTimes(1);
    expect(deps.exit).toHaveBeenCalledWith(1);
  });
});

function createRuntimeDeps(apiServer: FakeServer) {
  const db = { close: vi.fn() } as unknown as AppDatabase;
  const registry = {} as CollectorRegistry;

  return {
    apiPort: 4174,
    dataDir: "data",
    db,
    mkdir: vi.fn(),
    createDatabase: vi.fn(() => db),
    ensureSchema: vi.fn(),
    seedDevelopmentData: vi.fn(),
    createRegistry: vi.fn(() => registry),
    startApiServer: vi.fn(() => apiServer as unknown as Server),
    startScheduler: vi.fn(() => ({ stop: vi.fn(async () => undefined) })),
    log: vi.fn(),
    error: vi.fn(),
    exit: vi.fn()
  };
}

type FakeServer = EventEmitter & {
  close(callback?: (error?: Error) => void): void;
};

function createFakeServer(): FakeServer {
  const server = new EventEmitter() as FakeServer;
  server.close = (callback?: (error?: Error) => void) => {
    callback?.();
  };
  return server;
}
