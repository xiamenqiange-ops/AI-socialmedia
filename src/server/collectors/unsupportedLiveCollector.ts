import type { Platform } from "../../shared/types";
import type { CollectorAdapter } from "./types";

export function createUnsupportedLiveCollector(platform: Platform): CollectorAdapter {
  return {
    platform,
    async collect() {
      throw new Error(
        `Live ${platform} collection is not configured in this milestone. ` +
          "Choose an approved API or data service before enabling this adapter."
      );
    }
  };
}
