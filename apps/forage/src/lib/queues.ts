// Queue name constants shared across boss.ts and feed-crawler.ts.
// Kept dependency-free (no imports) to avoid recreating the boss.ts <-> feed-crawler.ts import cycle.
export const FEED_REFRESH_QUEUE = "feed-refresh"
export const FEED_REFRESH_ALL_QUEUE = "feed-refresh-all"
