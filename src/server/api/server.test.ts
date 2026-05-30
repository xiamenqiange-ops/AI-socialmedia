import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectAllAccounts } from "../collection/collectionService";
import { createFixtureRegistry } from "../collectors/fixtureCollector";
import type { CollectorAdapter, CollectorRegistry } from "../collectors/types";
import { createDatabase, type AppDatabase } from "../db/database";
import { listPosts, seedDefaultAccounts } from "../db/repositories";
import { ensureSchema } from "../db/schema";
import { createApiHandler, requestToApiRequest } from "./router";
import { createApiRequestListener } from "./server";

let db: AppDatabase;

beforeEach(async () => {
  db = createDatabase(":memory:");
  ensureSchema(db);
  seedDefaultAccounts(db);
  await collectAllAccounts(db, createFixtureRegistry());
});

afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});

describe("api router", () => {
  it("lists accounts", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/accounts" });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(response.body).toMatchObject({ accounts: expect.arrayContaining([expect.objectContaining({ platform: "x" })]) });
  });

  it("lists posts with filters from query params", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/posts?platform=x&q=public&sort=oldest" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      posts: [expect.objectContaining({ platform: "x", text: expect.stringContaining("public X-style post") })]
    });
  });

  it("rejects an invalid platform filter", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/posts?platform=mastodon" });

    expect(response).toMatchObject({
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Invalid platform filter" }
    });
  });

  it("rejects an invalid sort order", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/posts?sort=random" });

    expect(response).toMatchObject({
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Invalid sort order" }
    });
  });

  it("rejects invalid date filters", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const invalidFrom = await handler({ method: "GET", url: "/api/posts?from=2026-02-30" });
    const invalidTo = await handler({ method: "GET", url: "/api/posts?to=today" });

    expect(invalidFrom).toMatchObject({
      status: 400,
      body: { error: "Invalid from date" }
    });
    expect(invalidTo).toMatchObject({
      status: 400,
      body: { error: "Invalid to date" }
    });
  });

  it("returns post detail by id", async () => {
    const post = listPosts(db, { platform: "all", query: "", sort: "newest" })[0];
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: `/api/posts/${encodeURIComponent(post.id)}` });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ post: expect.objectContaining({ id: post.id, text: post.text }) });
  });

  it("rejects malformed encoded post ids", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/posts/%E0%A4%A" });

    expect(response).toMatchObject({
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Invalid post id" }
    });
  });

  it("returns JSON 404 for missing posts and unknown paths", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const missingPost = await handler({ method: "GET", url: "/api/posts/missing" });
    const unknownPath = await handler({ method: "GET", url: "/api/unknown" });

    expect(missingPost).toMatchObject({
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Post not found" }
    });
    expect(unknownPath).toMatchObject({
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Not found" }
    });
  });

  it("runs collection manually", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "POST", url: "/api/collect/run" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ runs: expect.arrayContaining([expect.objectContaining({ status: "success" })]) });
  });

  it("rejects manual collection from untrusted browser origins", async () => {
    const collect = vi.fn<CollectorAdapter["collect"]>(async () => []);
    const registry = createMockRegistry(collect);
    const handler = createApiHandler({ db, registry });

    const response = await handler({
      method: "POST",
      url: "/api/collect/run",
      headers: { origin: "https://example.com" }
    });

    expect(response).toMatchObject({
      status: 403,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Forbidden" }
    });
    expect(collect).not.toHaveBeenCalled();
  });

  it("allows manual collection from local browser origins", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({
      method: "POST",
      url: "/api/collect/run",
      headers: { origin: "http://127.0.0.1:5173" }
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ runs: expect.arrayContaining([expect.objectContaining({ status: "success" })]) });
  });

  it("lists recent collection runs", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/runs" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ runs: expect.arrayContaining([expect.objectContaining({ status: "success" })]) });
  });

  it("exports markdown and html", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const markdown = await handler({ method: "GET", url: "/api/export?format=markdown&q=public" });
    const html = await handler({ method: "GET", url: "/api/export?format=html&q=public" });

    expect(markdown.status).toBe(200);
    expect(markdown.headers["content-type"]).toBe("text/markdown; charset=utf-8");
    expect(markdown.text).toContain("# Social Timeline Export");
    expect(markdown.text).toContain("public");
    expect(html.status).toBe(200);
    expect(html.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(html.text).toContain("<!doctype html>");
    expect(html.text).toContain("public");
  });

  it("rejects unsupported export formats", async () => {
    const handler = createApiHandler({ db, registry: createFixtureRegistry() });

    const response = await handler({ method: "GET", url: "/api/export?format=pdf" });

    expect(response).toMatchObject({
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: { error: "Invalid export format" }
    });
  });
});

describe("api server", () => {
  it("maps IncomingMessage fields into an ApiRequest", () => {
    expect(requestToApiRequest({ method: "POST", url: "/api/collect/run", headers: { origin: "http://127.0.0.1:5173" } } as never)).toEqual({
      headers: { origin: "http://127.0.0.1:5173" },
      method: "POST",
      url: "/api/collect/run"
    });
    expect(requestToApiRequest({} as never)).toEqual({ headers: {}, method: "GET", url: "/" });
  });

  it("serializes handler responses through a Node request listener", async () => {
    const listener = createApiRequestListener({ db, registry: createFixtureRegistry() });
    const response = createMockResponse();

    await listener({ method: "GET", url: "/api/export?format=html&q=public" } as never, response as never);

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(response.body).toContain("<!doctype html>");
  });

  it("serializes JSON responses through a Node request listener", async () => {
    const listener = createApiRequestListener({ db, registry: createFixtureRegistry() });
    const response = createMockResponse();

    await listener({ method: "GET", url: "/api/accounts" } as never, response as never);

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(JSON.parse(response.body)).toMatchObject({
      accounts: expect.arrayContaining([expect.objectContaining({ platform: "weibo" })])
    });
  });

  it("passes request headers through the Node listener for mutation protection", async () => {
    const listener = createApiRequestListener({ db, registry: createFixtureRegistry() });
    const response = createMockResponse();

    await listener(
      { method: "POST", url: "/api/collect/run", headers: { origin: "https://example.com" } } as never,
      response as never
    );

    expect(response.statusCode).toBe(403);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(JSON.parse(response.body)).toEqual({ error: "Forbidden" });
  });

  it("returns a generic JSON 500 when the handler throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const listener = createApiRequestListener({
      db: {
        prepare() {
          throw new Error("database password leaked");
        }
      } as never,
      registry: createFixtureRegistry()
    });
    const response = createMockResponse();

    await listener({ method: "GET", url: "/api/accounts" } as never, response as never);

    expect(response.statusCode).toBe(500);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(JSON.parse(response.body)).toEqual({ error: "Internal server error" });
    expect(response.body).not.toContain("database password leaked");
    errorSpy.mockRestore();
  });
});

function createMockRegistry(collect: CollectorAdapter["collect"]): CollectorRegistry {
  return {
    weibo: { platform: "weibo", collect },
    x: { platform: "x", collect }
  };
}

function createMockResponse() {
  return {
    body: "",
    headers: {} as Record<string, string | number | readonly string[]>,
    statusCode: 0,
    setHeader(key: string, value: string | number | readonly string[]) {
      this.headers[key.toLowerCase()] = value;
    },
    end(chunk?: string | Uint8Array) {
      if (chunk) this.body += chunk.toString();
    }
  };
}
