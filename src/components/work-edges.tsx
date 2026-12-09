import Link from "next/link";
import { rangeLabel } from "../lib/format.ts";
import { itemDate, type LibraryItem } from "../lib/library.ts";
import { Cover } from "./library-grid";
import { NeighbourKeys } from "./neighbour-keys";

/**
 * Neighbours on wide desktop windows (2甲, 2026-12-07; extended to movies without the footer bar, 2026-12-09):
 * floating frosted edge handles at >=1280px, optionally paired with a quiet single-line footer bar for games.
 * Below 1280px or on touch devices, the poster neighbour cards remain in place and wide controls stay hidden.
 */
export function WorkEdges({ newer, older, measure, timeZone, listHref, listLabel, showFootNav = true, poster = false }: {
  newer: LibraryItem | null; older: LibraryItem | null; measure: string; timeZone: string;
  listHref: string; listLabel: string; showFootNav?: boolean; poster?: boolean;
}) {
  const edge = (entry: LibraryItem, side: "prev" | "next") => (
    <Link prefetch={false} className={`work__edge work__edge--${side}`} href={entry.href}>
      <span className="work__edge-arrow" aria-hidden="true">{side === "prev" ? "‹" : "›"}</span>
      <span className="work__edge-body">
        <span className="work__edge-cover" aria-hidden="true"><Cover image={entry.cover} title={entry.title} previewWidth={400} /></span>
        <span className="work__edge-text">
          <small>{side === "prev" ? <><kbd>←</kbd> 上一{measure}</> : <>下一{measure} <kbd>→</kbd></>}</small>
          <b>{entry.title}</b>
          <small>{rangeLabel(itemDate(entry), timeZone) ?? "日期未记录"}</small>
        </span>
      </span>
    </Link>
  );
  return (
    <>
      <nav className={`work__edges${poster ? " work__edges--poster" : ""}`} aria-label={`上一${measure}和下一${measure}`}>{newer ? edge(newer, "prev") : null}{older ? edge(older, "next") : null}</nav>
      {showFootNav ? (
        <nav className="work__foot-nav" aria-label={`底部上一${measure}和下一${measure}`}>
          {newer ? <Link prefetch={false} className="work__foot-prev" href={newer.href}>← 上一{measure}：{newer.title}</Link> : <span />}
          <Link prefetch={false} className="work__foot-list" href={listHref}>返回{listLabel}列表</Link>
          {older ? <Link prefetch={false} className="work__foot-next" href={older.href}>下一{measure}：{older.title} →</Link> : <span />}
        </nav>
      ) : null}
      <NeighbourKeys />
    </>
  );
}
