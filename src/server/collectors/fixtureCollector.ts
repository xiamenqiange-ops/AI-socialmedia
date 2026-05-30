import type { CollectorAdapter, CollectorRegistry, CollectedItem } from "./types";

const weiboItems: CollectedItem[] = [
  {
    sourceId: "fixture-weibo-1",
    canonicalUrl: "https://weibo.example/fixture-weibo-1",
    publishedAt: new Date("2026-05-29T09:20:00.000Z"),
    authorName: "Weibo Fixture",
    authorHandle: "weibo_fixture",
    text: "A public Weibo-style post with market context and a link saved in full.",
    media: [{ mediaType: "link", url: "https://example.com/report", sortOrder: 0 }],
    raw: { fixture: true, platform: "weibo", id: "fixture-weibo-1" }
  },
  {
    sourceId: "fixture-weibo-2",
    canonicalUrl: "https://weibo.example/fixture-weibo-2",
    publishedAt: new Date("2026-05-29T11:45:00.000Z"),
    authorName: "Weibo Fixture",
    authorHandle: "weibo_fixture",
    text: "Second Weibo-style update. This one includes an image URL for media persistence.",
    media: [{ mediaType: "image", url: "https://example.com/chart.jpg", sortOrder: 0 }],
    raw: { fixture: true, platform: "weibo", id: "fixture-weibo-2" }
  }
];

const xItems: CollectedItem[] = [
  {
    sourceId: "fixture-x-1",
    canonicalUrl: "https://x.example/fixture-x-1",
    publishedAt: new Date("2026-05-29T10:15:00.000Z"),
    authorName: "X Fixture",
    authorHandle: "x_fixture",
    text: "A public X-style post. The adapter keeps the complete captured text.",
    media: [],
    quote: { text: "Quoted source context", url: "https://x.example/quoted" },
    raw: { fixture: true, platform: "x", id: "fixture-x-1" }
  },
  {
    sourceId: "fixture-x-2",
    canonicalUrl: "https://x.example/fixture-x-2",
    publishedAt: new Date("2026-05-29T12:25:00.000Z"),
    authorName: "X Fixture",
    authorHandle: "x_fixture",
    text: "A longer X-style post used to check card collapsing and detail rendering in the UI. It contains enough words to exercise long text behavior without depending on a live platform.",
    media: [{ mediaType: "link", url: "https://example.com/thread", sortOrder: 0 }],
    raw: { fixture: true, platform: "x", id: "fixture-x-2" }
  }
];

export function createFixtureRegistry(): CollectorRegistry {
  return {
    weibo: createFixtureCollector("weibo", weiboItems),
    x: createFixtureCollector("x", xItems)
  };
}

function createFixtureCollector(
  platform: CollectorAdapter["platform"],
  items: CollectedItem[]
): CollectorAdapter {
  return {
    platform,
    async collect({ since, limit }) {
      const filtered = since
        ? items.filter((item) => item.publishedAt && item.publishedAt.getTime() >= since.getTime())
        : items;
      return filtered.slice(0, limit ?? filtered.length);
    }
  };
}
