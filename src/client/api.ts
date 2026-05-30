import type { AccountConfig, CollectionRun, TimelineFilters, TimelinePost } from "../shared/types";

export type ExportFormat = "markdown" | "html";

type AccountsPayload = {
  accounts: AccountConfig[];
};

type PostsPayload = {
  posts: TimelinePost[];
};

type RunsPayload = {
  runs: CollectionRun[];
};

export async function fetchAccounts(): Promise<AccountConfig[]> {
  const payload = await getJson<AccountsPayload>("/api/accounts");
  return payload.accounts;
}

export async function fetchPosts(filters: TimelineFilters): Promise<TimelinePost[]> {
  const payload = await getJson<PostsPayload>(postsUrl(filters));
  return payload.posts;
}

export async function fetchRuns(): Promise<CollectionRun[]> {
  const payload = await getJson<RunsPayload>("/api/runs");
  return payload.runs;
}

export async function runCollection(): Promise<CollectionRun[]> {
  const payload = await getJson<RunsPayload>("/api/collect/run", { method: "POST" });
  return payload.runs;
}

export function exportUrl(filters: TimelineFilters, format: ExportFormat): string {
  const params = filtersToParams(filters);
  params.set("format", format);
  return `/api/export?${params.toString()}`;
}

function postsUrl(filters: TimelineFilters): string {
  return `/api/posts?${filtersToParams(filters).toString()}`;
}

function filtersToParams(filters: TimelineFilters): URLSearchParams {
  const params = new URLSearchParams();
  params.set("platform", filters.platform);
  if (filters.accountId) params.set("accountId", filters.accountId);
  if (filters.query.trim()) params.set("q", filters.query.trim());
  params.set("sort", filters.sort);
  return params;
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const message = await readErrorMessage(response);
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? `Request failed with status ${response.status}`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}
