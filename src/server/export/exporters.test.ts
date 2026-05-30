import { describe, expect, it } from "vitest";
import type { TimelinePost } from "../../shared/types";
import { exportHtml, exportMarkdown } from "./exporters";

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
    text: "Full text must be exported.\nSecond line stays readable.",
    quoteText: "Quoted market context.",
    quoteUrl: "https://weibo.example/q1",
    media: [
      { mediaType: "image", url: "https://example.com/a.jpg", sortOrder: 0 },
      { mediaType: "link", url: "https://example.com/report", sortOrder: 1 }
    ]
  }
];

describe("exporters", () => {
  it("exports full Markdown content with source URLs, quotes, and media", () => {
    const markdown = exportMarkdown(posts);

    expect(markdown).toContain("# Social Timeline Export");
    expect(markdown).toContain("WEIBO - Finance A");
    expect(markdown).toContain("finance_a");
    expect(markdown).toContain("2026-05-29T10:00:00.000Z");
    expect(markdown).toContain("2026-05-29T10:05:00.000Z");
    expect(markdown).toContain("https://weibo.example/w1");
    expect(markdown).toContain("Full text must be exported.\nSecond line stays readable.");
    expect(markdown).toContain("Quoted market context.");
    expect(markdown).toContain("https://weibo.example/q1");
    expect(markdown).toContain("https://example.com/a.jpg");
    expect(markdown).toContain("https://example.com/report");
  });

  it("exports escaped HTML content with line breaks", () => {
    const html = exportHtml([{ ...posts[0], text: "<script>alert(1)</script>\nnext" }]);

    expect(html).toContain("<!doctype html>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;<br>next");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  it("escapes HTML quote and media attributes", () => {
    const html = exportHtml([
      {
        ...posts[0],
        quoteText: "<b>quote</b>",
        quoteUrl: "https://example.com/quote?x=<script>",
        media: [{ mediaType: "image", url: "https://example.com/image?caption=\"bad\"", sortOrder: 0 }]
      }
    ]);

    expect(html).toContain("&lt;b&gt;quote&lt;/b&gt;");
    expect(html).toContain("href=\"https://example.com/quote?x=&lt;script&gt;\"");
    expect(html).toContain("href=\"https://example.com/image?caption=&quot;bad&quot;\"");
    expect(html).not.toContain("<b>quote</b>");
  });

  it("renders unsafe URL schemes as plain escaped text in HTML", () => {
    const html = exportHtml([
      {
        ...posts[0],
        canonicalUrl: "javascript:alert(1)",
        quoteUrl: "data:text/html,<script>alert(1)</script>",
        media: [{ mediaType: "link", url: "javascript:alert(2)", sortOrder: 0 }]
      }
    ]);

    expect(html).not.toContain("href=\"javascript:alert(1)\"");
    expect(html).not.toContain("href=\"data:text/html");
    expect(html).not.toContain("href=\"javascript:alert(2)\"");
    expect(html).toContain("javascript:alert(1)");
    expect(html).toContain("data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("javascript:alert(2)");
  });

  it("renders invalid URLs as plain escaped text and preserves quote line breaks", () => {
    const html = exportHtml([
      {
        ...posts[0],
        canonicalUrl: "not a url",
        quoteText: "first quote line\nsecond quote line",
        quoteUrl: "also not a url",
        media: [{ mediaType: "link", url: "relative/path", sortOrder: 0 }]
      }
    ]);

    expect(html).not.toContain("href=\"not a url\"");
    expect(html).not.toContain("href=\"also not a url\"");
    expect(html).not.toContain("href=\"relative/path\"");
    expect(html).toContain("not a url");
    expect(html).toContain("also not a url");
    expect(html).toContain("relative/path");
    expect(html).toContain("<blockquote>first quote line<br>second quote line</blockquote>");
  });
});
