"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, type MouseEvent } from "react";
import type { Album, ImageAsset, Page } from "../../contracts/content.ts";
import { albumCovers, albumMeta } from "../lib/album.ts";
import { isPlainClick } from "../lib/dom.ts";
import { initialPageIdentity } from "../lib/paging-cache.ts";
import { AlbumCover } from "./album-cover";
import { enterAlbum, takeAlbumVisit } from "./album-pager";
import { ListTail } from "./list-tail";
import { pagingMessage, usePagedList } from "./use-paged-list";

/** One album in the list. The first is `lead`: from 800 up it is the wide card, unless it has no cover (album.css). */
export function AlbumCard({ album, timeZone, covers = albumCovers(album), lead = false, onOpen }: {
  album: Album; timeZone: string; covers?: readonly ImageAsset[]; lead?: boolean; onOpen?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link href={album.href} prefetch={false} className="album-list__card" data-album={album.id} onClick={onOpen}>
      <AlbumCover key={covers.map(image => image.src).join(" ")} images={covers} photoCount={album.photoCount} lead={lead} />
      <span className="album-list__body">
        <span className="album-list__title">{album.title}</span>
        <span className="album-list__meta">{albumMeta(album, timeZone)}</span>
        {lead && album.summary ? <span className="album-list__summary">{album.summary}</span> : null}
      </span>
    </Link>
  );
}

/**
 * The photos page's albums. The first page comes from the server; past it the list loads on, like the other
 * lists (U18, 2026-10-24). Coming back from an album puts the list where it was and focus on the album seen last.
 */
export function AlbumGrid({ initial, pageSize, timeZone }: { initial: Page<Album>; pageSize: number; timeZone: string }) {
  const { items, restarted, total, paged, ...paging } = usePagedList<Album>("/api/content/album", { limit: String(pageSize) }, initial, true);
  const list = useRef<HTMLUListElement>(null);
  const identity = initialPageIdentity(initial);

  // After usePagedList has put its rows and its position back, and before anything is painted.
  useLayoutEffect(() => {
    const visit = takeAlbumVisit();
    if (!visit) return;
    // The list has changed since: it starts from its top.
    if (visit.list !== identity) { window.scrollTo({ top: 0, behavior: "instant" }); return; }
    window.scrollTo({ top: visit.scrollY, behavior: "instant" });
    const card = list.current?.querySelector<HTMLElement>(`[data-album="${CSS.escape(visit.last)}"]`);
    if (!card) return;
    const { top, bottom } = card.getBoundingClientRect();
    if (visit.last !== visit.entered && (top < 0 || bottom > window.innerHeight)) card.scrollIntoView({ block: "center", behavior: "instant" });
    card.focus({ preventScroll: true });
    // Once, as the list comes on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!items.length) return <div className="state"><p>还没有相册。</p></div>;
  return (
    <>
      {restarted ? <p className="notice" role="status" style={{ marginBottom: 20 }}>相册有更新，已从头重新加载。</p> : null}
      <ul ref={list} className="album-list">
        {items.map((album, index) => (
          <li key={album.id}><AlbumCard album={album} timeZone={timeZone} lead={index === 0} onOpen={event => { if (isPlainClick(event)) enterAlbum(album.id, identity); }} /></li>
        ))}
      </ul>
      {paged ? <ListTail className="library__more album-list__more" paging={paging} label="加载更多相册" status={pagingMessage(paging.problem, items.length, "个相册", total)} /> : null}
    </>
  );
}
