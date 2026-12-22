import { cache } from "react";
import { publicCacheHash } from "./policy.ts";

/** The first accepted projection and any disagreements belong to this RSC render only. */
export function createRenderVersion() {
  let first: string | undefined;
  let mixed = false;
  return {
    observe(stamp: string) {
      first ??= stamp;
      if (first !== stamp) mixed = true;
    },
    revision(start: string | null) {
      if (mixed) return null;
      return first === undefined ? start : publicCacheHash(first);
    },
  };
}

export const renderVersion = cache(createRenderVersion);
