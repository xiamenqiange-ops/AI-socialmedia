import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import type { TimelineFilters } from "../../shared/types";
import { collectAllAccounts } from "../collection/collectionService";
import type { CollectorRegistry } from "../collectors/types";
import type { AppDatabase } from "../db/database";
import { getPostById, listAccounts, listPosts, listRecentRuns } from "../db/repositories";
import { exportHtml, exportMarkdown } from "../export/exporters";

export type ApiRequest = {
  method: string;
  url: string;
  headers?: IncomingHttpHeaders;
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

type ParsedFilters =
  | { ok: true; filters: TimelineFilters }
  | { ok: false; response: ApiResponse };

export function createApiHandler({ db, registry }: ApiDeps) {
  return async function handle(request: ApiRequest): Promise<ApiResponse> {
    const url = new URL(request.url, "http://127.0.0.1");

    if (request.method === "GET" && url.pathname === "/api/accounts") {
      return json({ accounts: listAccounts(db) });
    }

    if (request.method === "GET" && url.pathname === "/api/posts") {
      const parsed = parseFiltersFromUrl(url);
      if (!parsed.ok) return parsed.response;
      return json({ posts: listPosts(db, parsed.filters) });
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/posts/")) {
      const id = safeDecodePathSegment(url.pathname.slice("/api/posts/".length));
      if (!id) return badRequest("Invalid post id");
      const post = getPostById(db, id);
      return post ? json({ post }) : json({ error: "Post not found" }, 404);
    }

    if (request.method === "POST" && url.pathname === "/api/collect/run") {
      if (!isTrustedMutationRequest(request)) return json({ error: "Forbidden" }, 403);
      const runs = await collectAllAccounts(db, registry);
      return json({ runs });
    }

    if (request.method === "GET" && url.pathname === "/api/runs") {
      return json({ runs: listRecentRuns(db) });
    }

    if (request.method === "GET" && url.pathname === "/api/export") {
      const parsed = parseFiltersFromUrl(url);
      if (!parsed.ok) return parsed.response;
      const format = url.searchParams.get("format") ?? "markdown";
      if (!isExportFormat(format)) return badRequest("Invalid export format");

      if (format === "html") {
        const posts = listPosts(db, parsed.filters);
        return text(exportHtml(posts), "text/html; charset=utf-8");
      }

      const posts = listPosts(db, parsed.filters);
      return text(exportMarkdown(posts), "text/markdown; charset=utf-8");
    }

    return json({ error: "Not found" }, 404);
  };
}

export function requestToApiRequest(request: IncomingMessage): ApiRequest {
  return {
    headers: request.headers ?? {},
    method: request.method ?? "GET",
    url: request.url ?? "/"
  };
}

function parseFiltersFromUrl(url: URL): ParsedFilters {
  const platform = url.searchParams.get("platform") ?? "all";
  if (!isPlatformFilter(platform)) return { ok: false, response: badRequest("Invalid platform filter") };

  const from = parseDateFilter(url.searchParams.get("from"), "from");
  if (!from.ok) return from;

  const to = parseDateFilter(url.searchParams.get("to"), "to");
  if (!to.ok) return to;

  const sort = url.searchParams.get("sort") ?? "newest";
  if (!isSortOrder(sort)) return { ok: false, response: badRequest("Invalid sort order") };

  return {
    ok: true,
    filters: {
      platform,
      accountId: url.searchParams.get("accountId") || undefined,
      query: url.searchParams.get("q") || "",
      from: from.value,
      to: to.value,
      sort
    }
  };
}

function parseDateFilter(
  value: string | null,
  name: "from" | "to"
): { ok: true; value?: string } | { ok: false; response: ApiResponse } {
  if (!value) return { ok: true };
  if (!isValidCalendarDate(value)) return { ok: false, response: badRequest(`Invalid ${name} date`) };
  return { ok: true, value };
}

function isPlatformFilter(value: string): value is TimelineFilters["platform"] {
  return value === "all" || value === "weibo" || value === "x";
}

function isSortOrder(value: string): value is TimelineFilters["sort"] {
  return value === "newest" || value === "oldest";
}

function isExportFormat(value: string): value is "markdown" | "html" {
  return value === "markdown" || value === "html";
}

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function safeDecodePathSegment(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

function badRequest(message: string): ApiResponse {
  return json({ error: message }, 400);
}

function isTrustedMutationRequest(request: ApiRequest): boolean {
  const origin = getHeader(request.headers, "origin");
  return !origin || isTrustedLocalOrigin(origin);
}

function getHeader(headers: IncomingHttpHeaders | undefined, name: string): string | undefined {
  const value = headers?.[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return value;
}

function isTrustedLocalOrigin(value: string): boolean {
  try {
    const origin = new URL(value);
    return (
      (origin.protocol === "http:" || origin.protocol === "https:") &&
      (origin.hostname === "127.0.0.1" || origin.hostname === "localhost" || origin.hostname === "::1")
    );
  } catch {
    return false;
  }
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
