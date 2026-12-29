"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, useTransition } from "react";
import type { ContentKind } from "../../contracts/content.ts";
import type { SearchPage } from "../../contracts/website.ts";
import { readApi } from "../lib/read-api.ts";
import { kindLabels, searchHref } from "../lib/search.ts";
import { readRememberedKindCounts, type RememberedKindCounts } from "./search-history";

/** Retry the submitted URL, including its section, without changing the search field. */
export function SearchRetry({ busy }: { busy: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="search-recovery" aria-busy={pending}>
      <p role="status">{pending ? "正在搜索…" : busy ? "暂时搜不了，请稍后再试。" : "这次搜索没有成功，请稍后再试。"}</p>
      <button type="button" className="search-recovery__action" disabled={pending} onClick={() => {
        if (!pending) startTransition(() => router.refresh());
      }}>{pending ? "正在搜索…" : "重新搜索"}</button>
    </div>
  );
}

function otherCount({ total, kindCounts }: Pick<SearchPage, "total" | "kindCounts">, kind: ContentKind) {
  if (total === 0) return kindCounts && Object.keys(kindCounts).length ? null : 0;
  if (!total || !Number.isSafeInteger(total) || !kindCounts) return null;
  const local = kindCounts[kind] ?? 0;
  return Number.isSafeInteger(local) && local >= 0 && local < total ? total - local : null;
}

// Page answers survive history navigation, but not a reload.
const pageAnswers = new Map<string, { count: number | null; expires: number }>();

function pageAnswer(query: string, kind: ContentKind, key: string) {
  const now = Date.now();
  for (const [id, entry] of pageAnswers) {
    if (entry.expires <= now) pageAnswers.delete(id);
  }
  const saved = readRememberedKindCounts(query);
  return saved && saved.total > 0 ? otherCount(saved, kind) : pageAnswers.get(key)?.count;
}

export function useSearchEmpty(
  query: string | null,
  kind: ContentKind | null,
  allCounts?: RememberedKindCounts | null,
  open = true,
) {
  const [answers, setAnswers] = useState(() => new Map<string, number | null>());
  if (!open && answers.size) setAnswers(new Map());
  const key = `${kind}:${query}`;
  const answer = answers.get(key);
  const palette = allCounts !== undefined;
  const known = allCounts?.query === query && allCounts.total > 0 ? allCounts : null;

  // Restore after hydration but before paint, including inconclusive replies.
  useLayoutEffect(() => {
    if (!open || !query || !kind || known || answer !== undefined) return;
    const remember = (count: number | null) => setAnswers(current => new Map(current).set(key, count));
    const cached = palette ? undefined : pageAnswer(query, kind, key);
    if (cached !== undefined) {
      remember(cached);
      return;
    }
    const control = new AbortController();
    const timer = setTimeout(async () => {
      let count: number | null = null;
      try {
        const params = new URLSearchParams({ q: query, limit: "1" });
        const { data } = await readApi<SearchPage>(`/api/search?${params}`, { signal: control.signal });
        count = data && otherCount(data, kind);
      } catch {
        // The section result is still valid when the wider search is unavailable.
      }
      if (control.signal.aborted) return;
      if (!palette) pageAnswers.set(key, { count, expires: Date.now() + 300_000 });
      remember(count);
    }, palette ? 400 : 0);
    return () => { clearTimeout(timer); control.abort(); };
  }, [open, query, kind, palette, known, key, answer]);

  const count = known && kind ? otherCount(known, kind) : answer;
  const widen = !!kind && count !== 0;
  const message = widen
    ? `${kindLabels[kind] ?? "当前栏目"}里没有找到“${query}”${count ? `，其他栏目有 ${count} 条` : ""}。`
    : `全站都没有找到“${query}”。`;
  return { message, widen };
}

export function SearchEmpty({ query, kind }: { query: string; kind: ContentKind | null }) {
  const { message, widen } = useSearchEmpty(query, kind);
  const focused = useRef(false);
  const linkRef = useCallback((link: HTMLAnchorElement | null) => {
    focused.current = false;
    if (!link) return;
    // Focus may predate hydration. Check it just before React removes the link.
    return () => { focused.current = document.activeElement === link; };
  }, []);
  return (
    <div className="search-recovery">
      <p role="status">{message}</p>
      {widen ? (
        <Link
          className="search-recovery__action" href={searchHref(query, null)} prefetch={false}
          ref={linkRef}
        >搜索全部栏目</Link>
      ) : (
        <button type="button" className="search-recovery__action" ref={button => {
          if (button && focused.current) {
            focused.current = false;
            button.focus();
          }
        }} onClick={() => {
          const field = document.querySelector<HTMLInputElement>("form.search__form .search__input:enabled");
          field?.focus();
          field?.select();
        }}>修改关键词</button>
      )}
    </div>
  );
}
