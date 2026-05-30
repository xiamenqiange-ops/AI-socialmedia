import type { TimelinePost } from "../../shared/types";

export function exportMarkdown(posts: TimelinePost[]): string {
  const lines = ["# Social Timeline Export", ""];

  for (const post of posts) {
    lines.push(`## ${post.platform.toUpperCase()} - ${post.authorName}`);
    lines.push("");
    lines.push(`- Author: ${post.authorName} (@${post.authorHandle})`);
    lines.push(`- Platform: ${post.platform}`);
    lines.push(`- Published: ${post.publishedAt}`);
    lines.push(`- Collected: ${post.collectedAt}`);
    if (post.canonicalUrl) lines.push(`- Original: ${post.canonicalUrl}`);
    lines.push("");
    lines.push(post.text);
    lines.push("");

    if (post.quoteText || post.quoteUrl) {
      lines.push("Quote:");
      if (post.quoteText) lines.push(post.quoteText);
      if (post.quoteUrl) lines.push(post.quoteUrl);
      lines.push("");
    }

    if (post.media.length > 0) {
      lines.push("Media:");
      for (const media of post.media) lines.push(`- ${media.mediaType}: ${media.url}`);
      lines.push("");
    }
  }

  return `${lines.join("\n").trim()}\n`;
}

export function exportHtml(posts: TimelinePost[]): string {
  const items = posts.map(renderPostHtml).join("\n");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Social Timeline Export</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 920px; margin: 0 auto; padding: 32px; line-height: 1.6; }
    article { border-bottom: 1px solid #ddd; padding: 20px 0; }
  </style>
</head>
<body>
  <h1>Social Timeline Export</h1>
  ${items}
</body>
</html>`;
}

function renderPostHtml(post: TimelinePost): string {
  const original = post.canonicalUrl
    ? `<p><strong>Original:</strong> ${renderSafeLink(post.canonicalUrl)}</p>`
    : "";
  const quoteText = post.quoteText ? `<blockquote>${escapeMultilineHtml(post.quoteText)}</blockquote>` : "";
  const quoteUrl = post.quoteUrl
    ? `<p><strong>Quote URL:</strong> ${renderSafeLink(post.quoteUrl)}</p>`
    : "";
  const media = post.media.length > 0 ? `<ul>${post.media.map(renderMediaHtml).join("")}</ul>` : "";

  return `<article>
    <h2>${escapeHtml(post.platform.toUpperCase())} - ${escapeHtml(post.authorName)}</h2>
    <p><strong>Author:</strong> ${escapeHtml(post.authorName)} (@${escapeHtml(post.authorHandle)})</p>
    <p><strong>Platform:</strong> ${escapeHtml(post.platform)}</p>
    <p><strong>Published:</strong> ${escapeHtml(post.publishedAt)}</p>
    <p><strong>Collected:</strong> ${escapeHtml(post.collectedAt)}</p>
    ${original}
    <p>${escapeHtml(post.text).replace(/\n/g, "<br>")}</p>
    ${quoteText}
    ${quoteUrl}
    ${media}
  </article>`;
}

function renderMediaHtml(item: TimelinePost["media"][number]): string {
  return `<li>${escapeHtml(item.mediaType)}: ${renderSafeLink(item.url)}</li>`;
}

function renderSafeLink(value: string): string {
  if (!isSafeUrl(value)) return escapeHtml(value);
  return `<a href="${escapeAttribute(value)}">${escapeHtml(value)}</a>`;
}

function isSafeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeMultilineHtml(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/`/g, "&#096;");
}
