import { describe, expect, it } from "vitest";
import { filterPosts } from "./filters";
import type { TimelinePost } from "./types";

const posts: TimelinePost[] = [
  {
    id: "post_1",
    platform: "weibo",
    accountId: "acc_1",
    sourcePostId: "w1",
    canonicalUrl: "https://weibo.example/w1",
    publishedAt: "2026-05-29T10:00:00.000Z",
    collectedAt: "2026-05-29T10:05:00.000Z",
    authorName: "Finance A",
    authorHandle: "finance_a",
    text: "Market liquidity improved today.",
    media: []
  },
  {
    id: "post_2",
    platform: "x",
    accountId: "acc_2",
    sourcePostId: "x1",
    canonicalUrl: "https://x.example/x1",
    publishedAt: "2026-05-29T11:00:00.000Z",
    collectedAt: "2026-05-29T11:05:00.000Z",
    authorName: "Institution B",
    authorHandle: "inst_b",
    text: "Policy signal from the afternoon meeting.",
    quoteText: "Liquidity desk recap",
    quoteUrl: "https://quotes.example/liquidity",
    media: []
  },
  {
    id: "post_3",
    platform: "x",
    accountId: "acc_1",
    sourcePostId: "x2",
    canonicalUrl: "https://x.example/x2",
    publishedAt: "2026-05-28T09:00:00.000Z",
    collectedAt: "2026-05-28T09:05:00.000Z",
    authorName: "Finance A",
    authorHandle: "finance_a",
    text: "Forwarded analyst commentary.",
    repostUrl: "https://reposts.example/analyst-thread",
    media: []
  }
];

describe("filterPosts", () => {
  it("filters by platform and query", () => {
    const result = filterPosts(posts, { platform: "x", query: "policy", sort: "newest" });
    expect(result.map((post) => post.id)).toEqual(["post_2"]);
  });

  it("filters by account", () => {
    const result = filterPosts(posts, { platform: "all", accountId: "acc_1", query: "", sort: "newest" });
    expect(result.map((post) => post.id)).toEqual(["post_1", "post_3"]);
  });

  it("filters by inclusive date range", () => {
    const result = filterPosts(posts, {
      platform: "all",
      query: "",
      from: "2026-05-29",
      to: "2026-05-29",
      sort: "newest"
    });

    expect(result.map((post) => post.id)).toEqual(["post_2", "post_1"]);
  });

  it("matches query against quote text and URL fields", () => {
    expect(filterPosts(posts, { platform: "all", query: "desk recap", sort: "newest" }).map((post) => post.id)).toEqual([
      "post_2"
    ]);
    expect(filterPosts(posts, { platform: "all", query: "quotes.example", sort: "newest" }).map((post) => post.id)).toEqual([
      "post_2"
    ]);
    expect(
      filterPosts(posts, { platform: "all", query: "analyst-thread", sort: "newest" }).map((post) => post.id)
    ).toEqual(["post_3"]);
  });

  it("sorts newest first by default request", () => {
    const result = filterPosts(posts, { platform: "all", query: "", sort: "newest" });
    expect(result.map((post) => post.id)).toEqual(["post_2", "post_1", "post_3"]);
  });

  it("sorts oldest first when requested", () => {
    const result = filterPosts(posts, { platform: "all", query: "", sort: "oldest" });
    expect(result.map((post) => post.id)).toEqual(["post_3", "post_1", "post_2"]);
  });
});
