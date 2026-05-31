import { ExternalLink, Image, MessageSquareQuote, Repeat2 } from "lucide-react";
import type { AccountConfig, TimelinePost } from "../../shared/types";
import { safeExternalUrl } from "../safeUrl";

type PostCardProps = {
  post: TimelinePost;
  account?: AccountConfig;
  onOpen: (post: TimelinePost, returnFocusTarget: HTMLElement) => void;
};

export function PostCard({ post, account, onOpen }: PostCardProps) {
  const originalUrl = safeExternalUrl(post.canonicalUrl);

  return (
    <article className="post-card">
      <div className="post-card__rail" aria-hidden="true" />
      <div className="post-card__body">
        <header className="post-card__header">
          <div>
            <div className="post-card__author">{post.authorName}</div>
            <div className="muted">
              @{post.authorHandle} · {account?.displayName ?? post.accountId}
            </div>
          </div>
          <div className="post-card__meta">
            <span className={`platform platform--${post.platform}`}>{post.platform}</span>
            <time dateTime={post.publishedAt}>{formatDateTime(post.publishedAt)}</time>
          </div>
        </header>

        <p className="post-card__text">{post.text}</p>

        <div className="post-card__signals" aria-label="Post context">
          <span title="Collected">
            Collected {formatDateTime(post.collectedAt)}
          </span>
          {post.quoteText || post.quoteUrl ? (
            <span title="Quote">
              <MessageSquareQuote aria-hidden="true" size={15} />
              Quote
            </span>
          ) : null}
          {post.repostUrl ? (
            <span title="Repost">
              <Repeat2 aria-hidden="true" size={15} />
              Repost
            </span>
          ) : null}
          {post.media.length ? (
            <span title="Media">
              <Image aria-hidden="true" size={15} />
              {post.media.length} media
            </span>
          ) : null}
        </div>

        <footer className="post-card__footer">
          {originalUrl ? (
            <a href={originalUrl} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" size={15} />
              Original
            </a>
          ) : post.canonicalUrl ? (
            <span className="muted">Unsafe original URL: {post.canonicalUrl}</span>
          ) : (
            <span className="muted">No original URL</span>
          )}
          <button type="button" className="link-button" onClick={(event) => onOpen(post, event.currentTarget)}>
            Open details for {post.authorName}
          </button>
        </footer>
      </div>
    </article>
  );
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "short",
    timeZone: "UTC",
    year: "numeric"
  })
    .format(date)
    .replace(",", "");
}
