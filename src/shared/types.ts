export type Platform = "weibo" | "x";

export type ScheduleType = "interval" | "fixed_times";

export type SortOrder = "newest" | "oldest";

export type AccountConfig = {
  id: string;
  platform: Platform;
  sourceId: string;
  handle: string;
  displayName: string;
  enabled: boolean;
  scheduleType: ScheduleType;
  scheduleValue: string;
  createdAt: string;
  updatedAt: string;
};

export type TimelineMedia = {
  id?: string;
  mediaType: "image" | "video" | "link";
  url: string;
  previewUrl?: string;
  altText?: string;
  sortOrder: number;
};

export type TimelinePost = {
  id: string;
  platform: Platform;
  accountId: string;
  sourcePostId?: string;
  canonicalUrl?: string;
  publishedAt: string;
  collectedAt: string;
  authorName: string;
  authorHandle: string;
  text: string;
  quoteText?: string;
  quoteUrl?: string;
  repostUrl?: string;
  media: TimelineMedia[];
};

export type TimelineFilters = {
  platform: Platform | "all";
  accountId?: string;
  query: string;
  from?: string;
  to?: string;
  sort: SortOrder;
};

export type CollectionRun = {
  id: string;
  accountId: string;
  startedAt: string;
  finishedAt?: string;
  status: "running" | "success" | "error";
  itemsSeen: number;
  itemsInserted: number;
  itemsUpdated: number;
  errorMessage?: string;
};
