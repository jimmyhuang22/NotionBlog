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
  // A film's page opens on its wide cinema hero band + full-width timeline card + centered single-column body (2026-12-09).
  if (kind === "movie") return (
    <div className="page-loading" role="status" aria-label="正在加载">
      <div className="film-band film-band--loading work-loading">
        <div className="wrap film-band__in">
          <nav className="game-band__nav" aria-hidden="true"><span className="skeleton work-loading__crumb" /></nav>
          <div className="film-hero">
            <div className="film-hero__poster work__cover"><span className="skeleton cover work-loading__cover" /></div>
            <div className="film-hero__info" aria-hidden="true">
              <span className="skeleton work-loading__crumb" />
              <span className="skeleton work-loading__title" />
              <span className="skeleton work-loading__line" style={{ width: "44%" }} />
              <span className="skeleton work-loading__line" style={{ width: "36%" }} />
            </div>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="film-page work-loading" aria-hidden="true">
          <section className="card game-card game-card--dates film-dates">
            <span className="skeleton work-loading__line" style={{ width: "86%" }} />
            <span className="skeleton work-loading__line" style={{ width: "58%" }} />
          </section>
          <div className="film-page__body">{lines}</div>
        </div>
      </div>
    </div>
  );
  // A book's page opens on its quiet paper studio hero + full-width reading journey + centered single-column body (2026-12-10).
  if (kind === "book") return (
    <div className="page-loading" role="status" aria-label="正在加载">
      <div className="book-band work-loading">
        <div className="wrap book-band__in">
          <nav className="game-band__nav" aria-hidden="true"><span className="skeleton work-loading__crumb" /></nav>
          <div className="book-hero">
            <div className="book-poster work__cover"><span className="skeleton cover work-loading__cover" /></div>
            <div className="book-hero__info" aria-hidden="true">
              <span className="skeleton work-loading__crumb" />
              <span className="skeleton work-loading__title" />
              <span className="skeleton work-loading__line" style={{ width: "36%" }} />
              <span className="skeleton work-loading__line" style={{ width: "48%" }} />
            </div>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="book-detail-page work-loading" aria-hidden="true">
          <section className="card game-card game-card--dates film-dates">
            <span className="skeleton work-loading__line" style={{ width: "80%" }} />
            <span className="skeleton work-loading__line" style={{ width: "52%" }} />
          </section>
          <div className="book-page__body">{lines}</div>
        </div>
      </div>
    </div>
  );
  // A game's page opens on its full-width dark band and a two-column card layout (2026-11-24); hold the same band height and card outlines so nothing jumps when the page arrives.
  return (
    <div className="page-loading" role="status" aria-label="正在加载">
      <div className="game-band game-band--loading work-loading">
        <div className="wrap game-band__in">
          <nav className="game-band__nav" aria-hidden="true"><span className="skeleton work-loading__crumb" /></nav>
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
          <section className="card game-card game-card--dates">
            <span className="skeleton work-loading__line" style={{ width: "86%" }} />
            <span className="skeleton work-loading__line" style={{ width: "62%" }} />
          </section>
          <aside className="work-game__side">
            <section className="card game-card game-record">
              <span className="skeleton game-loading__head" />
              <span className="skeleton work-loading__line" style={{ width: "58%" }} />
              <span className="skeleton work-loading__line" style={{ width: "42%" }} />
              <div className="game-record__about">
                <span className="skeleton work-loading__line" style={{ width: "74%" }} />
                <span className="skeleton work-loading__line" style={{ width: "52%" }} />
              </div>
            </section>
          </aside>
          <div className="work-game__main">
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
