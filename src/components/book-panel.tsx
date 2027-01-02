"use client";

import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";

type View = "review" | "excerpts";

/**
 * A book's review and excerpts in one centered editorial column (方案 1, 2026-12-10):
 * when both exist, switches cleanly between "读后感" and "摘录 N" (syncing "#excerpts" in the URL hash
 * without adding history entries) so long excerpt lists never bury the owner's own review.
 * When only one exists, renders it directly without redundant tabs.
 */
export function BookPanel({ review, excerpts, excerptCount, empty }: {
  review: ReactNode;
  excerpts: ReactNode;
  excerptCount: number;
  empty: ReactNode;
}) {
  const hasReview = review !== null && review !== undefined && review !== false;
  const hasExcerpts = excerpts !== null && excerpts !== undefined && excerpts !== false;
  const [view, setView] = useState<View>(hasReview ? "review" : "excerpts");
  const [switched, setSwitched] = useState(false);
  const base = useId();

  useEffect(() => {
    if (!hasReview || !hasExcerpts) return;
    const sync = () => {
      if (window.location.hash === "#excerpts") setView("excerpts");
      else if (window.location.hash === "#review") setView("review");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [hasReview, hasExcerpts]);

  if (!hasReview && !hasExcerpts) return <>{empty}</>;

  const both = hasReview && hasExcerpts;
  const ids = {
    reviewTab: `${base}-tr`,
    excerptsTab: `${base}-te`,
    reviewPanel: `${base}-pr`,
    excerptsPanel: `${base}-pe`,
    title: `${base}-h`,
  };

  const show = (next: View) => {
    if (next !== view) setSwitched(true);
    setView(next);
    const hash = next === "excerpts" ? "#excerpts" : "";
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}${hash}`);
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const next: View = view === "review" ? "excerpts" : "review";
    show(next);
    document.getElementById(next === "review" ? ids.reviewTab : ids.excerptsTab)?.focus();
  };

  return (
    <section className="book-panel" data-switched={switched ? "" : undefined} aria-labelledby={both ? undefined : ids.title} aria-label={both ? "读后感与摘录" : undefined}>
      {both ? (
        <div className="book-panel__tabs" role="tablist" aria-label="读后感与摘录" onKeyDown={onKey}>
          <button
            type="button"
            role="tab"
            id={ids.reviewTab}
            aria-controls={ids.reviewPanel}
            aria-selected={view === "review"}
            tabIndex={view === "review" ? 0 : -1}
            onClick={() => show("review")}
          >
            读后感
          </button>
          <button
            type="button"
            role="tab"
            id={ids.excerptsTab}
            aria-controls={ids.excerptsPanel}
            aria-selected={view === "excerpts"}
            tabIndex={view === "excerpts" ? 0 : -1}
            onClick={() => show("excerpts")}
          >
            摘录{excerptCount ? <span className="book-panel__count">{excerptCount}</span> : null}
          </button>
        </div>
      ) : hasExcerpts ? (
        <div className="book-panel__head">
          <h2 id={ids.title} className="book-panel__title">摘录</h2>
          {excerptCount ? <small>{excerptCount} 条</small> : null}
        </div>
      ) : null}
      {hasReview ? (
        <div id={ids.reviewPanel} role={both ? "tabpanel" : undefined} aria-labelledby={both ? ids.reviewTab : undefined} hidden={both && view !== "review"}>
          {review}
        </div>
      ) : null}
      {hasExcerpts ? (
        <div id={ids.excerptsPanel} role={both ? "tabpanel" : undefined} aria-labelledby={both ? ids.excerptsTab : undefined} hidden={both && view !== "excerpts"}>
          <div className="book-excerpts">{excerpts}</div>
        </div>
      ) : null}
    </section>
  );
}
