"use client";

import type { ContentKind } from "../../contracts/content.ts";
import { pushRecentQuery, readQuery, RECENT_SEARCHES_KEY } from "../lib/search.ts";

const KIND_COUNTS_KEY = "notionblog-search-kind-counts-v1";

export function readRecentQueries(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: string[] = [];
    for (const item of parsed) {
      const q = readQuery(item);
      if (q) valid.push(q);
    }
    return valid.slice(0, 5);
  } catch {
    return [];
  }
}

export function saveRecentQuery(raw: string): string[] {
  const next = pushRecentQuery(readRecentQueries(), raw, 5);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Private browsing or quota errors must never break search navigation.
  }
  return next;
}

export function clearRecentQueries(): void {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export interface RememberedKindCounts {
  query: string;
  total: number;
  kindCounts: Partial<Record<ContentKind, number>>;
}

export function rememberAllKindCounts(query: string, total: number, kindCounts: Partial<Record<ContentKind, number>>): void {
  try {
    const payload: RememberedKindCounts = { query, total, kindCounts };
    window.sessionStorage.setItem(KIND_COUNTS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors.
  }
}

export function readRememberedKindCounts(query: string): RememberedKindCounts | null {
  try {
    const raw = window.sessionStorage.getItem(KIND_COUNTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedKindCounts> | null;
    if (!parsed || parsed.query !== query || typeof parsed.total !== "number" || !parsed.kindCounts || typeof parsed.kindCounts !== "object") return null;
    return { query: parsed.query, total: parsed.total, kindCounts: parsed.kindCounts };
  } catch {
    return null;
  }
}
