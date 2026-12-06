"use client";

import { useParams } from "next/navigation";
import { librarySections } from "../lib/library.ts";

/**
 * A work's page while it is on its way, in the page's own shape: the cover in its place and
 * proportions, then the title and a few facts. It shows the moment a card is pressed (the cards
 * fetch this much on hover, focus or touch), so the press answers at once even when the page itself
 * takes a few seconds.
 */
export function LibraryDetailLoading() {
  const { type } = useParams<{ type: string }>();
  const kind = librarySections[type]?.kind ?? "movie";
  const lines = [42, 64, 56, 48].map(width => <span key={width} className="skeleton work-loading__line" style={{ width: `${width}%` }} />);
  // A film's page opens on its dark band with the poster over the edge (2026-11-19); the wait takes the same shape.
  if (kind === "movie") return (
    <div className="page-loading" role="status" aria-label="正在加载">
      <div className="work-band work-loading">
        <div className="wrap work-band__in">
          <nav className="crumbs" aria-hidden="true"><span className="skeleton work-loading__crumb" /></nav>
          <div className="work-band__text"><span className="skeleton work-loading__title" /></div>
        </div>
      </div>
      <div className="wrap">
        <div className="work-film work-loading">
          <aside className="work-film__side"><div className="work-film__poster work__cover"><span className="skeleton cover work-loading__cover" /></div></aside>
          <div className="work-film__main">{lines}</div>
        </div>
      </div>
    </div>
  );
  // A book's page is the shelf: the cover in a left column, the title and the reading beside it (2026-11-19).
  if (kind === "book") return (
    <div className="wrap page-loading" role="status" aria-label="正在加载">
      <nav className="crumbs" aria-hidden="true"><span className="skeleton work-loading__crumb" /></nav>
      <div className="work-book work-loading">
        <aside className="work-book__side"><div className="work-book__cover work__cover"><span className="skeleton cover work-loading__cover" /></div></aside>
        <div className="work-book__main"><span className="skeleton work-loading__title" />{lines}</div>
      </div>
    </div>
  );
  // A game's page opens on its full-width dark band and a two-column card layout (2026-11-24); hold the same band height and card outlines so nothing jumps when the page arrives.
  return (
    <div className="page-loading" role="status" aria-label="正在加载">
      <div className="game-band game-band--loading work-loading">
        <div className="wrap game-band__in">
          <nav className="crumbs" aria-hidden="true"><span className="skeleton work-loading__crumb" /></nav>
          <div className="game-band__text">
            <span className="skeleton work-loading__title" />
            <div className="game-band__platforms" aria-hidden="true">
              <span className="skeleton game-loading__chip" />
              <span className="skeleton game-loading__chip" />
            </div>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="work-game work-loading" aria-hidden="true">
          <aside className="work-game__side">
            <section className="card game-card game-record">
              <span className="skeleton game-loading__head" />
              <span className="skeleton work-loading__line" style={{ width: "58%" }} />
              <span className="skeleton work-loading__line" style={{ width: "42%" }} />
            </section>
            <section className="card game-card game-about">
              <span className="skeleton game-loading__head" />
              <span className="skeleton work-loading__line" style={{ width: "74%" }} />
              <span className="skeleton work-loading__line" style={{ width: "52%" }} />
            </section>
          </aside>
          <div className="work-game__main">
            <section className="card game-card game-card--dates">
              <span className="skeleton work-loading__line" style={{ width: "86%" }} />
              <span className="skeleton work-loading__line" style={{ width: "62%" }} />
            </section>
            <section className="card game-card game-panel">
              <span className="skeleton game-loading__head" />
              {lines}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
