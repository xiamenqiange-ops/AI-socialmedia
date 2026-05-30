import type { TimelineFilters, TimelinePost } from "./types";

export function filterPosts(posts: TimelinePost[], filters: TimelineFilters): TimelinePost[] {
  const query = filters.query.trim().toLowerCase();

  return posts
    .filter((post) => filters.platform === "all" || post.platform === filters.platform)
    .filter((post) => !filters.accountId || post.accountId === filters.accountId)
    .filter((post) => !filters.from || post.publishedAt >= `${filters.from}T00:00:00.000Z`)
    .filter((post) => !filters.to || post.publishedAt <= `${filters.to}T23:59:59.999Z`)
    .filter((post) => {
      if (!query) return true;
      return [
        post.text,
        post.authorName,
        post.authorHandle,
        post.canonicalUrl ?? "",
        post.quoteText ?? "",
        post.quoteUrl ?? "",
        post.repostUrl ?? ""
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => {
      const diff = Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
      return filters.sort === "oldest" ? diff : -diff;
    });
}
