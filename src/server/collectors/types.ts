import type { AccountConfig, Platform, TimelineMedia } from "../../shared/types";

export type CollectRequest = {
  account: AccountConfig;
  since?: Date;
  limit?: number;
};

export type CollectedQuote = {
  text?: string;
  url?: string;
};

export type CollectedItem = {
  sourceId?: string;
  canonicalUrl?: string;
  publishedAt?: Date;
  authorName?: string;
  authorHandle?: string;
  text: string;
  media: Omit<TimelineMedia, "id">[];
  quote?: CollectedQuote;
  repostUrl?: string;
  raw: unknown;
};

export interface CollectorAdapter {
  platform: Platform;
  collect(request: CollectRequest): Promise<CollectedItem[]>;
}

export type CollectorRegistry = Record<Platform, CollectorAdapter>;
