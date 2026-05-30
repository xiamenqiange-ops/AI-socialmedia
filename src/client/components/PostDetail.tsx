import { useEffect, useRef, type KeyboardEvent } from "react";
import { ExternalLink, X } from "lucide-react";
import type { AccountConfig, TimelinePost } from "../../shared/types";
import { safeExternalUrl } from "../safeUrl";
import { formatDateTime } from "./PostCard";

type PostDetailProps = {
  post: TimelinePost;
  account?: AccountConfig;
  onClose: () => void;
};

export function PostDetail({ post, account, onClose }: PostDetailProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = dialogRef.current
      ? Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
      : [];
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        aria-label="Post detail"
        aria-modal="true"
        className="modal"
        ref={dialogRef}
        role="dialog"
        onKeyDown={handleKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal__header">
          <div>
            <div className="eyebrow">{post.platform} · {account?.displayName ?? post.accountId}</div>
            <h2>{post.authorName}</h2>
            <p className="muted">@{post.authorHandle}</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close post detail"
            onClick={onClose}
            ref={closeButtonRef}
          >
            <X aria-hidden="true" size={19} />
          </button>
        </header>

        <div className="detail-section detail-text">{post.text}</div>

        <dl className="detail-grid">
          <div>
            <dt>Published</dt>
            <dd>Published {formatLongDateTime(post.publishedAt)}</dd>
          </div>
          <div>
            <dt>Collected</dt>
            <dd>Collected {formatLongDateTime(post.collectedAt)}</dd>
          </div>
          {post.sourcePostId ? (
            <div>
              <dt>Source ID</dt>
              <dd>{post.sourcePostId}</dd>
            </div>
          ) : null}
        </dl>

        <div className="detail-links">
          <DetailLink href={post.canonicalUrl} label="Open original" />
          <DetailLink href={post.quoteUrl} label="Quoted post" />
          <DetailLink href={post.repostUrl} label="Repost source" />
        </div>

        {post.quoteText ? (
          <section className="detail-section">
            <h3>Quote</h3>
            <p>{post.quoteText}</p>
          </section>
        ) : null}

        {post.media.length ? (
          <section className="detail-section">
            <h3>Media</h3>
            <ul className="media-list">
              {[...post.media]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((media, index) => {
                  const label = media.altText || `${media.mediaType} ${index + 1}`;
                  const safeUrl = safeExternalUrl(media.url);
                  return (
                    <li key={media.id ?? `${media.url}-${index}`}>
                      {safeUrl ? (
                        <a href={safeUrl} target="_blank" rel="noreferrer">
                          <ExternalLink aria-hidden="true" size={15} />
                          {label}
                        </a>
                      ) : (
                        <span>{media.url}</span>
                      )}
                      <span>{media.mediaType}</span>
                      {media.previewUrl ? <small>{media.previewUrl}</small> : null}
                    </li>
                  );
                })}
            </ul>
          </section>
        ) : null}
      </section>
    </div>
  );
}

function DetailLink({ href, label }: { href?: string; label: string }) {
  const safeUrl = safeExternalUrl(href);
  if (!href) return null;
  if (!safeUrl) return <span className="unsafe-url">{href}</span>;
  return (
    <a href={safeUrl} target="_blank" rel="noreferrer">
      <ExternalLink aria-hidden="true" size={15} />
      {label}
    </a>
  );
}

function formatLongDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "long",
    timeZone: "UTC",
    year: "numeric"
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")} ${part("day")}, ${part("year")}, ${part("hour")}:${part("minute")}`;
}
