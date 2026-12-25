"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { Album, ContentLink, ImageAsset, Page } from "../../contracts/content.ts";
import { albumCovers } from "../lib/album.ts";
import { isPlainClick } from "../lib/dom.ts";
import { readApi } from "../lib/read-api.ts";
import { CoverImage } from "./cover-image";

/**
 * The visit that began by opening an album from the list: which one, the one looked at last, and where the list
 * stood. Going back to the list puts the reader there again. An album opened by its address starts no visit, so the
 * list then opens at its top. Kept in memory for this tab only.
 * Only the album's own way back (`returning`) and the browser's back to the very history entry the album was opened
 * from (`entry`) count as going back. Any other way to the list, such as the site's header or quick search, opens it
 * afresh at its top. A browser without the Navigation API just does not get the focus on going back.
 */
interface Visit { entered: string; last: string; scrollY: number; list: string; entry: string | undefined }
let visit: Visit | null = null;
let returning = false;
const historyEntry = () => (window as { navigation?: { currentEntry?: { key: string } | null } }).navigation?.currentEntry?.key;

/** Called as an album is opened from the list; `list` identifies what the list held. */
export function enterAlbum(id: string, list: string) { visit = { entered: id, last: id, scrollY: window.scrollY, list, entry: historyEntry() }; }

/** Taken once by the list as it comes back on screen; null when the reader did not come back but opened it anew. */
export function takeAlbumVisit(): Visit | null {
  const taken = visit && (returning || visit.entry !== undefined && visit.entry === historyEntry()) ? visit : null;
  visit = null;
  returning = false;
  return taken;
}

const inAlbums = () => /^\/photos(\/|$)/.test(window.location.pathname);

/** The way back to the list. With a visit to go back to, the list itself decides where the page stands, not the link. */
export function AlbumReturn({ className, children }: { className?: string; children: ReactNode }) {
  const [kept, setKept] = useState(false);
  useEffect(() => { setKept(visit !== null); }, []);
  return <Link href="/photos" className={className} scroll={!kept} onClick={(event: MouseEvent<HTMLAnchorElement>) => { if (isPlainClick(event)) returning = true; }}>{children}</Link>;
}

/** A neighbour as the pager draws it: the adapters give a title and an address, the list also knows the cover. */
export type AlbumNeighbour = ContentLink & { cover?: ImageAsset | null };
/** null: known to be the first or the last album. undefined: not known, and nothing is said. */
interface Neighbours { newer?: AlbumNeighbour | null; older?: AlbumNeighbour | null }

const PAGE = 50;
const asNeighbour = (album: Album): AlbumNeighbour => ({ title: album.title, href: album.href, cover: albumCovers(album)[0] ?? null });

/** Finds an album's neighbours in the list's own order with at most two reads; what those do not show stays unknown. */
async function findNeighbours(id: string, signal: AbortSignal): Promise<Neighbours> {
  const read = async (cursor: string | null) => {
    const query = new URLSearchParams({ limit: String(PAGE), ...(cursor ? { cursor } : {}) });
    return (await readApi<Page<Album>>(`/api/content/album?${query}`, { signal })).data;
  };
  const first = await read(null);
  if (!first) return {};
  let { items, hasMore } = first;
  let at = items.findIndex(album => album.id === id);
  if (first.nextCursor && hasMore && (at < 0 || at === items.length - 1)) {
    // Without the second page what the first one showed still holds.
    const second = await read(first.nextCursor).catch(() => null);
    signal.throwIfAborted();
    if (second) {
      const seen = new Set(items.map(album => album.id));
      items = [...items, ...second.items.filter(album => !seen.has(album.id))];
      hasMore = second.hasMore;
      at = items.findIndex(album => album.id === id);
    }
  }
  if (at < 0) return {};
  const newer = items[at - 1], older = items[at + 1];
  return { newer: newer ? asNeighbour(newer) : null, older: older ? asNeighbour(older) : hasMore ? undefined : null };
}

function Side({ neighbour, next = false }: { neighbour: AlbumNeighbour | null | undefined; next?: boolean }) {
  const place = `album-pager__side${next ? " album-pager__side--next" : ""}`;
  if (neighbour === undefined) return <span className={place} aria-hidden="true" />;
  if (neighbour === null) return <p className={`${place} album-pager__end`}>{next ? "已经是最后一本" : "已经是第一本"}</p>;
  const blank = <span className="album-pager__blank"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5h16v13H4zM4 15l4.5-4 3.5 3 2.5-2 5.5 4" /></svg></span>;
  return (
    <Link href={neighbour.href} prefetch={false} className={`${place} album-pager__link`}>
      {/* Decoration: the direction and the album's name are the link's name. */}
      <span className="album-pager__thumb" aria-hidden="true">
        {neighbour.cover ? <CoverImage className="album-pager__picture" image={neighbour.cover} previewWidth={400} label="封面" lazy sized={false} fallback={blank} /> : blank}
      </span>
      <span className="album-pager__words"><span className="album-pager__way">{next ? "下一本" : "上一本"}</span><span className="album-pager__title">{neighbour.title}</span></span>
    </Link>
  );
}

/**
 * The end of an album: the one before it in the list, the way back, the one after it. Neighbours reported with the
 * album are used as they are; otherwise they are looked up in the list once the reader comes near. When that fails
 * only the way back is shown.
 */
export function AlbumPager({ id, adjacent }: { id: string; adjacent?: { newer: AlbumNeighbour | null; older: AlbumNeighbour | null } }) {
  const root = useRef<HTMLElement>(null);
  const [found, setFound] = useState<Neighbours | null>(null);
  const given = adjacent !== undefined;

  // The album on show is the one the list goes back to. Leaving the albums altogether ends the visit.
  useEffect(() => {
    if (visit) visit.last = id;
    returning = false;
    return () => { if (!inAlbums()) visit = null; };
  }, [id]);

  useEffect(() => {
    const element = root.current;
    if (given || !element) return;
    const request = new AbortController();
    const look = () => {
      findNeighbours(id, request.signal).catch(() => ({})).then(result => { if (!request.signal.aborted) setFound(result); });
    };
    if (typeof IntersectionObserver === "undefined") { look(); return () => request.abort(); }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      look();
    }, { rootMargin: "600px 0px" });
    observer.observe(element);
    return () => { observer.disconnect(); request.abort(); };
  }, [id, given]);

  const { newer, older } = adjacent ?? found ?? {};
  // Until the answer is in, both places are held; with nothing to say they go.
  const sides = !given && !found || newer !== undefined || older !== undefined;
  return (
    <nav ref={root} className="album-pager" aria-label="其他相册">
      {sides ? <Side neighbour={newer} /> : null}
      <AlbumReturn className="album-pager__back">返回相册</AlbumReturn>
      {sides ? <Side neighbour={older} next /> : null}
    </nav>
  );
}
