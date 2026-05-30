import type { AccountConfig } from "../../shared/types";
import type { CollectedItem } from "../collectors/types";

export function normalizeCollectedItem(account: AccountConfig, item: CollectedItem) {
  if (!item.sourceId && !item.canonicalUrl) {
    throw new Error(
      `Collected item must include sourceId or canonicalUrl before upsert for ${account.platform}:${account.id}`
    );
  }

  const collectedAt = new Date().toISOString();

  return {
    platform: account.platform,
    accountId: account.id,
    sourcePostId: item.sourceId,
    canonicalUrl: item.canonicalUrl,
    publishedAt: (item.publishedAt ?? new Date()).toISOString(),
    collectedAt,
    authorName: item.authorName ?? account.displayName,
    authorHandle: item.authorHandle ?? account.handle,
    text: item.text,
    quoteText: item.quote?.text,
    quoteUrl: item.quote?.url,
    repostUrl: item.repostUrl,
    rawJson: JSON.stringify(item.raw ?? null),
    media: item.media
  };
}
