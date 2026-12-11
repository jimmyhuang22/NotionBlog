import type { ContentKind } from "../../contracts/content.ts";
import type { SearchHit } from "../../contracts/website.ts";
import { rangeLabel } from "./format.ts";
import { cardTimeLabel, knownStatusLabel, platformChips, type LibraryItem } from "./library.ts";
import { statusFocusHref } from "./status-focus.ts";

/** Sections a reader can narrow a search to, in navigation order, with the label shown on each result. */
export const searchKinds: [ContentKind, string][] = [
  ["status", "动态"], ["study-note", "笔记"], ["course", "课程"], ["post", "文章"], ["movie", "影视"],
  ["book", "书籍"], ["game", "游戏"], ["album", "相册"], ["project", "项目"], ["page", "关于"],
];

export const kindLabels: Record<string, string> = Object.fromEntries(searchKinds);

export const MAX_QUERY = 128;

/** The words to search for, as the search entry accepts them; null when there is nothing usable. */
export function readQuery(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const query = value.trim();
  return query.length > 0 && query.length <= MAX_QUERY && !/[\u0000-\u001f\u007f]/u.test(query) ? query : null;
}

/** A search address that keeps the words when the section changes. */
export function searchHref(query: string, kind: ContentKind | null): string {
  return `/search?${new URLSearchParams({ q: query, ...(kind ? { kind } : {}) })}`;
}

/** A status result must request its record, even when it is outside the first list page. */
export function searchResultHref(hit: Pick<SearchHit, "kind" | "id" | "href">): string {
  return hit.kind === "status" ? statusFocusHref(hit.id) : hit.href;
}

/** Course and parents distinguish duplicate titles for both keyboard and screen-reader users. */
export function searchResultLabel(hit: SearchHit): string {
  return [kindLabels[hit.kind] ?? "内容", hit.title, ...(hit.context ? [hit.context.courseLabel, ...hit.context.parentLabels] : [])].join("，");
}

/**
 * The text before, at and after the first place the query appears, ignoring case, so the match can
 * be marked. Null when it does not appear as written (a result can match on its title or a variant form).
 */
export function splitMatch(text: string, query: string): [string, string, string] | null {
  const at = query ? text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()) : -1;
  // Case folding can change a string's length; only trust the position when it did not.
  if (at < 0 || text.toLocaleLowerCase().length !== text.length) return null;
  return [text.slice(0, at), text.slice(at, at + query.length), text.slice(at + query.length)];
}

/** Whether a key press should open quick search: "/" outside a text field, or Ctrl/⌘ + K anywhere. */
export function isSearchShortcut(event: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; isComposing?: boolean }, typing: boolean): boolean {
  if (event.isComposing || event.altKey) return false;
  if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) return true;
  return event.key === "/" && !event.metaKey && !event.ctrlKey && !typing;
}

/** Arrow keys walk the options and wrap; -1 means nothing is chosen yet. */
export function stepOption(current: number, count: number, delta: 1 | -1): number {
  if (count <= 0) return -1;
  if (current < 0) return delta === 1 ? 0 : count - 1;
  return (current + delta + count) % count;
}

/**
 * An excerpt is read, not parsed: a Markdown table that came through as text ("| 水果 | 蔬菜 |" and a
 * "| ---- |" rule) is folded into "（表格）" (T-06). Text with a stray "|" but no table rule is left alone.
 */
/** Headings of the owner's Notion templates; in an excerpt they are words of the form, not of the record. */
const TEMPLATE_HEADINGS = new Set(["游玩内容目标", "游玩内容", "游玩目标", "游玩感受", "游玩录像", "截图", "感受", "感想", "书评", "摘录", "总结", "其他", "多刷记录"]);

export function withoutSearchTemplateHeadings(text: string): string {
  return text.split(/\s+/u).filter(word => word && !TEMPLATE_HEADINGS.has(word.replace(/[：:]$/u, ""))).join(" ");
}

/**
 * What a result shows under its title (the owner's pick 甲 of 2026-11-19): nothing when the title already holds
 * the words searched for, since the title then says why it was found; otherwise the excerpt without the template's
 * headings, tables folded. Empty when nothing of the record is left.
 */
export function hitExcerpt(hit: { title: string; excerpt: string }, query: string): string {
  if (!hit.excerpt || splitMatch(hit.title, query)) return "";
  return readableExcerpt(withoutSearchTemplateHeadings(hit.excerpt));
}

export function readableExcerpt(text: string): string {
  if (!/\|\s*:?-{3,}/u.test(text)) return text;
  const first = text.indexOf("|"), last = text.lastIndexOf("|");
  return `${text.slice(0, first).trimEnd()} （表格） ${text.slice(last + 1).trimStart()}`.trim();
}

/**
 * Default search scope inferred from the current route (2026-12-11):
 * home, search, about, and works open all-site search; section lists and their detail pages
 * default to that section's content kind (when enabled), with one-click/Backspace widening to all-site.
 */
export function searchScopeForPath(pathname: string, enabledKinds?: readonly ContentKind[]): ContentKind | null {
  const clean = pathname.split(/[?#]/u)[0] ?? "";
  let scope: ContentKind | null = null;
  if (clean === "/library/movies" || clean.startsWith("/library/movies/")) scope = "movie";
  else if (clean === "/library/books" || clean.startsWith("/library/books/")) scope = "book";
  else if (clean === "/library/games" || clean.startsWith("/library/games/")) scope = "game";
  else if (clean === "/photos" || clean.startsWith("/photos/")) scope = "album";
  else if (clean === "/status" || clean.startsWith("/status/")) scope = "status";
  else if (clean === "/study" || clean.startsWith("/study/")) scope = "study-note";
  else if (clean === "/blog" || clean.startsWith("/blog/")) scope = "post";
  else if (clean === "/projects" || clean.startsWith("/projects/")) scope = "project";
  if (!scope) return null;
  if (enabledKinds && !enabledKinds.includes(scope)) return null;
  return scope;
}

export type SearchCoverAspect = "poster" | "book" | "wide" | "album";

export function searchCoverAspect(kind: ContentKind): SearchCoverAspect | null {
  if (kind === "movie") return "poster";
  if (kind === "book") return "book";
  if (kind === "game") return "wide";
  if (kind === "album" || kind === "status") return "album";
  return null;
}

/**
 * Positive per-kind counts in canonical navigation order; zero-hit sections are omitted so filter rows stay quiet.
 */
export function positiveSearchKinds(
  kindCounts: Partial<Record<ContentKind, number>> | undefined,
  enabledKinds?: readonly ContentKind[],
): { kind: ContentKind; label: string; count: number }[] {
  if (!kindCounts) return [];
  const allowed = enabledKinds ? new Set(enabledKinds) : null;
  const rows: { kind: ContentKind; label: string; count: number }[] = [];
  for (const [kind, label] of searchKinds) {
    if (allowed && !allowed.has(kind)) continue;
    const count = kindCounts[kind] ?? 0;
    if (count > 0) rows.push({ kind, label, count });
  }
  return rows;
}

/**
 * Minimal identifying facts for a search hit (极简 v2, 2026-12-11):
 * omits the kind name when already narrowed to that kind, and picks only 1–2 high-signal fields
 * from SearchHitDetails so result rows stay scannable without repeating ratings or detail-page chrome.
 */
export function searchHitFacts(
  hit: Pick<SearchHit, "kind" | "details">,
  options: { scopedKind?: ContentKind | null; timeZone?: string } = {},
): string[] {
  const parts: string[] = [];
  if (options.scopedKind !== hit.kind) parts.push(kindLabels[hit.kind] ?? "内容");
  const details = hit.details;
  if (!details) return parts;
  const timeZone = options.timeZone ?? "Asia/Shanghai";
  switch (details.kind) {
    case "book": {
      const authors = details.authors.map(author => author.trim()).filter(Boolean).slice(0, 2);
      if (authors.length) parts.push(authors.join(" / "));
      else {
        const status = knownStatusLabel({ kind: "book", status: details.status } as LibraryItem);
        if (status) parts.push(status);
      }
      break;
    }
    case "movie": {
      const mediaType = details.mediaType?.trim();
      if (mediaType && mediaType !== "电影") parts.push(mediaType);
      const status = knownStatusLabel({ kind: "movie", status: details.status } as LibraryItem);
      if (status) parts.push(status);
      break;
    }
    case "game": {
      const chips = platformChips(details.platforms);
      if (chips[0]) parts.push(chips[0].label);
      const played = cardTimeLabel(details.playedTime);
      if (played) parts.push(played);
      else {
        const status = knownStatusLabel({ kind: "game", status: details.status } as LibraryItem);
        if (status) parts.push(status);
      }
      break;
    }
    case "album": {
      const date = rangeLabel(details.date, timeZone);
      if (date) parts.push(date);
      if (typeof details.photoCount === "number" && details.photoCount > 0) parts.push(`${details.photoCount} 张`);
      break;
    }
    case "status": {
      const date = rangeLabel(details.recordedAt, timeZone);
      if (date) parts.push(date);
      break;
    }
  }
  return parts;
}

export const RECENT_SEARCHES_KEY = "notionblog-search-recent-v1";

/** Maintain up to `max` recent trimmed valid queries, deduplicated case-insensitively with newest first. */
export function pushRecentQuery(list: readonly string[], raw: string, max = 5): string[] {
  const query = readQuery(raw);
  if (!query) return list.slice(0, max);
  const folded = query.toLocaleLowerCase();
  return [query, ...list.filter(entry => entry.toLocaleLowerCase() !== folded)].slice(0, max);
}
