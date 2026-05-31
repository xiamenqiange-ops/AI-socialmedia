import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import type { AccountConfig, CollectionRun, TimelinePost } from "../shared/types";

const accounts: AccountConfig[] = [
  {
    id: "acct-weibo",
    platform: "weibo",
    sourceId: "weibo-001",
    handle: "marketpulse",
    displayName: "Market Pulse",
    enabled: true,
    scheduleType: "interval",
    scheduleValue: "30m",
    createdAt: "2026-05-29T01:00:00.000Z",
    updatedAt: "2026-05-29T01:00:00.000Z"
  },
  {
    id: "acct-x",
    platform: "x",
    sourceId: "x-001",
    handle: "policydesk",
    displayName: "Policy Desk",
    enabled: true,
    scheduleType: "fixed_times",
    scheduleValue: "09:00,17:00",
    createdAt: "2026-05-29T01:00:00.000Z",
    updatedAt: "2026-05-29T01:00:00.000Z"
  }
];

const posts: TimelinePost[] = [
  {
    id: "post-weibo",
    platform: "weibo",
    accountId: "acct-weibo",
    sourcePostId: "wb-123",
    canonicalUrl: "https://weibo.example/post/weibo",
    publishedAt: "2026-05-30T02:15:00.000Z",
    collectedAt: "2026-05-30T02:20:00.000Z",
    authorName: "Market Pulse",
    authorHandle: "marketpulse",
    text: "A-share trading opened with semiconductors leading the tape.",
    quoteText: "Foundry utilization moved higher for the second week.",
    quoteUrl: "https://weibo.example/post/quote",
    repostUrl: "https://weibo.example/post/original",
    media: [
      {
        id: "media-1",
        mediaType: "image",
        url: "https://cdn.example/chart.png",
        previewUrl: "https://cdn.example/chart-thumb.png",
        altText: "Intraday sector chart",
        sortOrder: 0
      }
    ]
  },
  {
    id: "post-x",
    platform: "x",
    accountId: "acct-x",
    sourcePostId: "x-456",
    canonicalUrl: "https://x.example/post/x",
    publishedAt: "2026-05-29T12:00:00.000Z",
    collectedAt: "2026-05-29T12:05:00.000Z",
    authorName: "Policy Desk",
    authorHandle: "policydesk",
    text: "The committee published a fresh consultation schedule.",
    media: []
  }
];

const unsafePost: TimelinePost = {
  id: "post-unsafe",
  platform: "weibo",
  accountId: "acct-weibo",
  sourcePostId: "unsafe-1",
  canonicalUrl: "javascript:alert(1)",
  publishedAt: "2026-05-30T03:00:00.000Z",
  collectedAt: "2026-05-30T03:01:00.000Z",
  authorName: "Unsafe Feed",
  authorHandle: "unsafe_feed",
  text: "Unsafe links are collected as text and must not become clickable links.",
  quoteUrl: "data:text/html,hello",
  repostUrl: "ftp://example.com/source",
  media: [
    {
      id: "unsafe-media",
      mediaType: "link",
      url: "javascript:alert(2)",
      previewUrl: "data:image/svg+xml,preview",
      altText: "Unsafe media link",
      sortOrder: 0
    }
  ]
};

const runs: CollectionRun[] = [
  {
    id: "run-1",
    accountId: "acct-weibo",
    startedAt: "2026-05-30T02:00:00.000Z",
    finishedAt: "2026-05-30T02:01:00.000Z",
    status: "success",
    itemsSeen: 2,
    itemsInserted: 1,
    itemsUpdated: 1
  }
];

function installFetchMock() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input.toString(), "http://127.0.0.1");

    if (url.pathname === "/api/accounts") {
      return jsonResponse({ accounts });
    }

    if (url.pathname === "/api/posts") {
      const platform = url.searchParams.get("platform") ?? "all";
      const accountId = url.searchParams.get("accountId") ?? "";
      const query = url.searchParams.get("q") ?? "";
      const sort = url.searchParams.get("sort") ?? "newest";
      let filtered = posts.filter((post) => platform === "all" || post.platform === platform);
      filtered = accountId ? filtered.filter((post) => post.accountId === accountId) : filtered;
      filtered = query
        ? filtered.filter((post) => post.text.toLowerCase().includes(query.toLowerCase()))
        : filtered;
      filtered = [...filtered].sort((a, b) => {
        const diff = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
        return sort === "oldest" ? diff : -diff;
      });
      return jsonResponse({ posts: filtered });
    }

    if (url.pathname === "/api/runs") {
      return jsonResponse({ runs });
    }

    if (url.pathname === "/api/collect/run" && init?.method === "POST") {
      return jsonResponse({ runs });
    }

    throw new Error(`Unhandled request: ${url.pathname}`);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
    status: 200
  });
}

describe("App", () => {
  beforeEach(() => {
    installFetchMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders timeline posts loaded from the API in chronological order", async () => {
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Social Timeline" })).toBeInTheDocument();
    expect(await screen.findByText("A-share trading opened with semiconductors leading the tape.")).toBeInTheDocument();
    expect(screen.getByText("The committee published a fresh consultation schedule.")).toBeInTheDocument();

    const cards = screen.getAllByRole("article");
    expect(within(cards[0]).getByText("A-share trading opened with semiconductors leading the tape.")).toBeInTheDocument();
    expect(within(cards[0]).getByText(/Collected May 30 2026, 02:20/)).toBeInTheDocument();
    expect(within(cards[1]).getByText("The committee published a fresh consultation schedule.")).toBeInTheDocument();
    expect(within(cards[1]).getByText(/Collected May 29 2026, 12:05/)).toBeInTheDocument();
    expect(screen.getByLabelText("Platform")).toHaveValue("all");
    expect(screen.getByLabelText("Account")).toHaveValue("");
  });

  it("opens a detail modal that preserves full post context", async () => {
    render(<App />);

    const detailsButton = await screen.findByRole("button", { name: /open details for Market Pulse/i });
    detailsButton.focus();
    fireEvent.click(detailsButton);

    const dialog = await screen.findByRole("dialog", { name: /post detail/i });
    expect(within(dialog).getByRole("button", { name: /close post detail/i })).toHaveFocus();
    expect(within(dialog).getByText("A-share trading opened with semiconductors leading the tape.")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Open original" })).toHaveAttribute(
      "href",
      "https://weibo.example/post/weibo"
    );
    expect(within(dialog).getByText("Published May 30, 2026, 02:15")).toBeInTheDocument();
    expect(within(dialog).getByText("Collected May 30, 2026, 02:20")).toBeInTheDocument();
    expect(within(dialog).getByText("Foundry utilization moved higher for the second week.")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Quoted post" })).toHaveAttribute(
      "href",
      "https://weibo.example/post/quote"
    );
    expect(within(dialog).getByRole("link", { name: "Repost source" })).toHaveAttribute(
      "href",
      "https://weibo.example/post/original"
    );
    expect(within(dialog).getByRole("link", { name: "Intraday sector chart" })).toHaveAttribute(
      "href",
      "https://cdn.example/chart.png"
    );

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /post detail/i })).not.toBeInTheDocument();
    });
    expect(detailsButton).toHaveFocus();
  });

  it("renders unsafe collected URLs as text instead of executable links", async () => {
    posts.unshift(unsafePost);
    try {
      render(<App />);

      await screen.findByText("Unsafe links are collected as text and must not become clickable links.");
      const unsafeCard = screen.getAllByRole("article")[0];
      expect(within(unsafeCard).queryByRole("link", { name: "Original" })).not.toBeInTheDocument();
      expect(within(unsafeCard).getByText("Unsafe original URL: javascript:alert(1)")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /open details for Unsafe Feed/i }));
      const dialog = await screen.findByRole("dialog", { name: /post detail/i });

      expect(within(dialog).queryByRole("link", { name: "Open original" })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole("link", { name: "Quoted post" })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole("link", { name: "Repost source" })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole("link", { name: "Unsafe media link" })).not.toBeInTheDocument();
      expect(within(dialog).getByText("javascript:alert(1)")).toBeInTheDocument();
      expect(within(dialog).getByText("data:text/html,hello")).toBeInTheDocument();
      expect(within(dialog).getByText("ftp://example.com/source")).toBeInTheDocument();
      expect(within(dialog).getByText("javascript:alert(2)")).toBeInTheDocument();
    } finally {
      posts.shift();
    }
  });

  it("filters posts and keeps export links aligned with active filters", async () => {
    const fetchMock = vi.mocked(fetch);
    render(<App />);

    await screen.findByText("A-share trading opened with semiconductors leading the tape.");
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "committee" } });

    await waitFor(() => {
      expect(screen.queryByText("A-share trading opened with semiconductors leading the tape.")).not.toBeInTheDocument();
    });
    expect(screen.getByText("The committee published a fresh consultation schedule.")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /export markdown/i })).toHaveAttribute(
      "href",
      "/api/export?platform=x&q=committee&sort=newest&format=markdown"
    );
    expect(screen.getByRole("link", { name: /export html/i })).toHaveAttribute(
      "href",
      "/api/export?platform=x&q=committee&sort=newest&format=html"
    );
    expect(fetchMock).toHaveBeenLastCalledWith("/api/posts?platform=x&q=committee&sort=newest", undefined);
  });
});
