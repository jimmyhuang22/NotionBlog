"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { ContentKind } from "../../contracts/content.ts";
import type { SearchHit, SearchPage } from "../../contracts/website.ts";
import { imagePreviewSrc } from "../lib/content/image-preview.ts";
import {
  MAX_QUERY,
  hitExcerpt,
  isSearchShortcut,
  kindLabels,
  positiveSearchKinds,
  readQuery,
  searchCoverAspect,
  searchHitFacts,
  searchHref,
  searchResultHref,
  searchResultLabel,
  searchScopeForPath,
  stepOption,
} from "../lib/search.ts";
import { announceMove } from "./page-switch";
import { useSearchEmpty } from "./search-recovery";
import { Marked } from "./search-results";
import { SearchContextLine } from "./search-context-line";
import { clearRecentQueries, readRecentQueries, saveRecentQuery } from "./search-history";
import { closeOnBackdrop, useModal } from "./use-dismiss";
import { isPlainClick } from "../lib/dom.ts";
import { readApi, readProblem } from "../lib/read-api.ts";

const LIMIT = 6;
const DELAY = 280;

interface Results {
  status: "idle" | "loading" | "done" | "busy" | "failed";
  query: string | null;
  scope: ContentKind | null;
  hits: SearchHit[];
  total: number | null;
}
const idle: Results = { status: "idle", query: null, scope: null, hits: [], total: null };

interface AllScopeCounts {
  hasTotal: boolean;
  query: string;
  total: number;
  kindCounts: Partial<Record<ContentKind, number>>;
}

const Magnifier = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <circle cx="8" cy="8" r="5" />
    <path d="m12 12 3.5 3.5" />
  </svg>
);

const allLabel = (results: Results) =>
  typeof results.total === "number" && results.total > results.hits.length
    ? `查看全部 ${results.total} 条结果`
    : "在搜索页查看";

function HitRow({ hit, query, scope, timeZone }: { hit: SearchHit; query: string; scope: ContentKind | null; timeZone: string }) {
  const aspect = hit.cover ? searchCoverAspect(hit.kind) : null;
  const facts = searchHitFacts(hit, { scopedKind: scope, timeZone });
  const shown = hitExcerpt(hit, query);
  return (
    <>
      {hit.cover && aspect ? (
        <img
          className={`palette__thumb palette__thumb--${aspect}`}
          src={imagePreviewSrc(hit.cover, 400)}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
        />
      ) : null}
      <span className="palette__body">
        <span className="palette__title"><Marked text={hit.title} query={query} /></span>
        {facts.length || hit.context ? (
          <span className="palette__meta">
            {facts.length ? <span>{facts.join(" · ")}</span> : null}
            {facts.length && hit.context ? <span aria-hidden="true"> · </span> : null}
            {hit.context ? <SearchContextLine context={hit.context} /> : null}
          </span>
        ) : null}
        {shown ? <span className="palette__excerpt"><Marked text={shown} query={query} /></span> : null}
      </span>
      <span className="palette__go" aria-hidden="true">↵</span>
    </>
  );
}

/**
 * The header's unified command search (极简 v2, 2026-12-11).
 * A plain click, "/" or Ctrl/⌘ + K opens quick search over the current page:
 * on home/search/about it searches all sections; on a section list or detail page it defaults to that section
 * with a lightweight removable scope pill (click × or Backspace on empty input to widen to all-site).
 */
export function SearchPalette({ enabledKinds, timeZone = "Asia/Shanghai" }: { enabledKinds?: ContentKind[]; timeZone?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [scope, setScope] = useState<ContentKind | null>(null);
  const [results, setResults] = useState<Results>(idle);
  const [allCounts, setAllCounts] = useState<AllScopeCounts | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  // Text being composed by an input method is not a query yet; the search waits until it is committed.
  const [composing, setComposing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Skip debounce when the visitor explicitly toggles scope tabs or clicks a recent search chip.
  const instantNext = useRef(false);
  // The last completed list stays in place, dimmed and inert, until the next one replaces it (no collapse per keystroke).
  const [previous, setPrevious] = useState<Results | null>(null);
  const listId = useId();
  const query = readQuery(text);
  // Input changes render before the debounce runs; only the current query + scope can offer options.
  const showingResults = !composing && !!query && results.query === query && results.scope === scope && results.status === "done";
  // The last option leads to the search page with everything that matched.
  const count = showingResults && results.hits.length > 0 ? results.hits.length + 1 : 0;
  const selected = active >= 0 && active < count ? active : -1;
  const stale = !showingResults && !!query
    && (composing || results.query !== query || results.scope !== scope || results.status === "idle" || results.status === "loading")
    && previous?.status === "done" && previous.hits.length > 0 ? previous : null;

  const openPalette = () => {
    setScope(searchScopeForPath(pathname, enabledKinds));
    setRecent(readRecentQueries());
    setOpen(true);
  };

  useEffect(() => {
    if (open && selected >= 0) document.getElementById(`${listId}-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [open, selected, listId]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (!isSearchShortcut(event, typing)) return;
      // The key is the site's even when nothing opens: handed on, ⌘K would take the reader to the browser's own search box.
      event.preventDefault();
      if (document.querySelector('dialog[open], [aria-modal="true"]')) {
        if (dialog.current?.open) input.current?.select();
        return;
      }
      const pageField = document.querySelector<HTMLInputElement>("form.search__form .search__input:enabled");
      if (pageField) pageField.focus();
      else {
        setScope(searchScopeForPath(pathname, enabledKinds));
        setRecent(readRecentQueries());
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, enabledKinds]);

  useModal(dialog, open);

  // Run after showModal() so the scope button does not keep focus.
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // Following a result, or any other navigation, puts the palette away.
  useEffect(() => { dialog.current?.close(); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    if (!query) {
      setResults(idle);
      setPrevious(null);
      setAllCounts(null);
      setActive(-1);
      return;
    }
    if (composing) return;
    const control = new AbortController();
    const delay = instantNext.current ? 0 : DELAY;
    instantNext.current = false;
    const timer = setTimeout(async () => {
      setResults({ status: "loading", query, scope, hits: [], total: null });
      try {
        const params = new URLSearchParams({ q: query, limit: String(LIMIT), ...(scope ? { kinds: scope } : {}) });
        const reply = await readApi<SearchPage>(`/api/search?${params}`, { signal: control.signal });
        if (control.signal.aborted) return;
        if (reply.data) {
          const page = reply.data;
          const done: Results = { status: "done", query, scope, hits: page.items, total: page.total ?? null };
          setResults(done);
          setPrevious(done);
          setActive(page.items.length ? 0 : -1);
          if (scope === null && page.kindCounts) {
            setAllCounts({ query, hasTotal: page.total != null, total: page.total ?? page.items.length, kindCounts: page.kindCounts });
          }
        } else {
          setResults({ status: readProblem(reply.code), query, scope, hits: [], total: null });
          setPrevious(null);
          setActive(-1);
        }
      } catch {
        if (!control.signal.aborted) {
          setResults({ status: "failed", query, scope, hits: [], total: null });
          setPrevious(null);
          setActive(-1);
        }
      }
    }, delay);
    return () => { clearTimeout(timer); control.abort(); };
  }, [open, query, scope, composing, attempt]);

  function close() { dialog.current?.close(); }
  function remember(word: string | null) { if (word) saveRecentQuery(word); }
  function go(href: string, word: string | null) { remember(word); close(); announceMove(href); router.push(href); }
  function changeScope(next: ContentKind | null) {
    instantNext.current = true;
    setScope(next);
    setActive(-1);
    input.current?.focus();
  }
  function hrefOf(index: number): string | null {
    if (!showingResults || !results.query || index < 0 || index >= count) return null;
    return index < results.hits.length ? searchResultHref(results.hits[index]!) : searchHref(results.query, scope);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // While an input method is composing, Enter, Escape, Backspace and arrows belong to it.
    if (event.nativeEvent.isComposing || composing) return;
    if (event.key === "Backspace" && !text && scope) {
      event.preventDefault();
      changeScope(null);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(current => stepOption(current, count, event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const href = hrefOf(selected) ?? (query ? searchHref(query, scope) : null);
      if (href) go(href, query);
    }
  }

  const waiting = !!query && !composing && (results.query !== query || results.scope !== scope || results.status === "idle" || results.status === "loading");
  const retryable = !!query && !composing && results.query === query && results.scope === scope && (results.status === "busy" || results.status === "failed");
  const positiveTabs = query && allCounts?.query === query ? positiveSearchKinds(allCounts.kindCounts, enabledKinds) : [];
  const showTabs = positiveTabs.length > 1;
  const scopedLabel = scope ? (kindLabels[scope] ?? "当前栏目") : null;
  const empty = open && showingResults && !results.hits.length;
  const recovery = useSearchEmpty(empty ? query : null, scope, allCounts?.hasTotal ? allCounts : null, open);
  const message = !query ? (text.trim() ? "这个关键词太长，或者包含无法搜索的字符。" : "输入关键词，搜标题和正文。")
    : composing ? null
    : waiting ? "正在搜索…"
    : results.status === "busy" ? "暂时搜不了，请稍后再试。"
    : results.status === "failed" ? "这次搜索没有成功，请稍后再试。"
    : empty ? recovery.message
    : null;

  return (
    <>
      <Link
        className="icon-button" href="/search" aria-label="搜索" aria-haspopup="dialog" aria-keyshortcuts="/ Control+K Meta+K" prefetch={false}
        onClick={event => {
          // Modified clicks keep their meaning (new tab), and on the search page the link is already there.
          if (!isPlainClick(event) || pathname === "/search") return;
          event.preventDefault();
          openPalette();
        }}
      >
        <Magnifier />
      </Link>
      <dialog
        ref={dialog} className="palette" aria-label="搜索"
        onClose={() => {
          setOpen(false);
          setText("");
          setScope(null);
          setResults(idle);
          setPrevious(null);
          setAllCounts(null);
          setActive(-1);
          setComposing(false);
        }}
        onClick={closeOnBackdrop}
      >
        {open ? (
          <div className="palette__panel">
            <div className="palette__field">
              <Magnifier />
              {scopedLabel ? (
                <span className="palette__scope">
                  <span>{scopedLabel}</span>
                  <button type="button" onClick={() => changeScope(null)} aria-label={`取消仅搜${scopedLabel}，切换为全站搜索`} title="切回全站（或按退格）">×</button>
                </span>
              ) : null}
              <input
                ref={input} className="palette__input" type="search" role="combobox" aria-label="搜索内容" aria-autocomplete="list"
                aria-expanded={count > 0} aria-controls={listId} aria-activedescendant={selected >= 0 ? `${listId}-${selected}` : undefined}
                placeholder={scopedLabel ? `在${scopedLabel}中搜索…` : "搜标题和正文"} maxLength={MAX_QUERY} autoComplete="off" enterKeyHint="search"
                value={text} onChange={event => setText(event.target.value)} onKeyDown={onKeyDown}
                onCompositionStart={() => setComposing(true)}
                onCompositionEnd={event => { setComposing(false); setText((event.target as HTMLInputElement).value); }}
              />
              {text ? (
                <button
                  type="button"
                  className="palette__clear"
                  aria-label="清空输入"
                  onClick={() => {
                    setText("");
                    input.current?.focus();
                  }}
                >
                  ×
                </button>
              ) : null}
              <button type="button" className="palette__close" onClick={close} aria-label="关闭搜索">
                <kbd aria-hidden="true">Esc</kbd>
                <span aria-hidden="true">关闭</span>
              </button>
            </div>
            {showTabs ? (
              <div className="palette__tabs" role="tablist" aria-label="按栏目筛选">
                <button
                  type="button"
                  role="tab"
                  className="palette__tab"
                  aria-selected={scope === null}
                  onClick={() => changeScope(null)}
                >
                  全部<small>{allCounts!.total}</small>
                </button>
                {positiveTabs.map(entry => (
                  <button
                    key={entry.kind}
                    type="button"
                    role="tab"
                    className="palette__tab"
                    aria-selected={scope === entry.kind}
                    onClick={() => changeScope(entry.kind)}
                  >
                    {entry.label}<small>{entry.count}</small>
                  </button>
                ))}
              </div>
            ) : null}
            {!query && !text.trim() && recent.length > 0 ? (
              <div className="palette__recent" aria-label="最近搜索">
                <span className="palette__recent-label">最近</span>
                <div className="palette__recent-chips">
                  {recent.map(word => (
                    <button
                      key={word}
                      type="button"
                      className="palette__recent-chip"
                      onClick={() => {
                        instantNext.current = true;
                        setText(word);
                        input.current?.focus();
                      }}
                    >
                      {word}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="palette__recent-clear"
                  onClick={() => {
                    clearRecentQueries();
                    setRecent([]);
                    input.current?.focus();
                  }}
                >
                  清空
                </button>
              </div>
            ) : null}
            <ul id={listId} className={stale ? "palette__list palette__list--stale" : "palette__list"} role="listbox" aria-label="搜索结果" aria-busy={waiting || !!stale}>
              {showingResults ? results.hits.map((hit, index) => (
                <li key={`${hit.kind}:${hit.id}`} id={`${listId}-${index}`} className="palette__option" role="option" aria-selected={index === selected} onPointerMove={() => setActive(index)}>
                  <Link href={searchResultHref(hit)} aria-label={searchResultLabel(hit)} prefetch={false} tabIndex={-1} onClick={() => { remember(results.query); close(); }}>
                    <HitRow hit={hit} query={results.query!} scope={scope} timeZone={timeZone} />
                  </Link>
                </li>
              )) : stale ? (
                <>
                  {stale.hits.map(hit => (
                    <li key={`${hit.kind}:${hit.id}`} className="palette__option" role="presentation" aria-hidden="true">
                      <span className="palette__row"><HitRow hit={hit} query={stale.query!} scope={stale.scope} timeZone={timeZone} /></span>
                    </li>
                  ))}
                  <li className="palette__option palette__option--all" role="presentation" aria-hidden="true">
                    <span className="palette__row"><span>{allLabel(stale)}</span><span aria-hidden="true">→</span></span>
                  </li>
                </>
              ) : null}
              {count > 0 ? (
                <li id={`${listId}-${count - 1}`} className="palette__option palette__option--all" role="option" aria-selected={selected === count - 1} onPointerMove={() => setActive(count - 1)}>
                  <Link href={searchHref(results.query!, scope)} prefetch={false} tabIndex={-1} onClick={() => { remember(results.query); close(); }}>
                    <span>{allLabel(results)}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ) : null}
            </ul>
            {/* Before any typing the hint would only repeat the placeholder on screen; it is still read out (X-03). */}
            <div className={(!query && !text.trim()) || (stale && waiting) ? "palette__status visually-hidden" : "palette__status"}>
              <p role="status">{message}</p>
              {retryable ? (
                <button type="button" className="search-recovery__action" onClick={() => {
                  if (!retryable) return;
                  instantNext.current = true;
                  setResults({ status: "loading", query, scope, hits: [], total: null });
                  setActive(-1);
                  setAttempt(current => current + 1);
                  input.current?.focus();
                }}>重新搜索</button>
              ) : empty ? (
                recovery.widen ? (
                  <button type="button" className="palette__widen" onClick={() => changeScope(null)}>搜全站</button>
                ) : (
                  <button type="button" className="search-recovery__action" onClick={() => { input.current?.focus(); input.current?.select(); }}>修改关键词</button>
                )
              ) : null}
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
