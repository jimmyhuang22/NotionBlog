"use client";

import { useState, type CSSProperties } from "react";
import type { FilmTimelineData } from "../lib/movie-dates.ts";

/**
 * Full-width movie timeline card beneath the cinema hero.
 * Shows release date and viewing check-ins cleanly; when there are 5+ rewatches (6+ total nodes),
 * folds intermediate viewings behind an inline pill that expands a multi-column viewing log grid.
 */
export function FilmTimeline({ data }: { data: FilmTimelineData }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`card game-card game-card--dates film-dates${data.folded ? " film-dates--folded" : ""}`} aria-label="观影时间线">
      {data.oneYear ? <p className="game-dates__one-year" aria-hidden="true">{data.oneYear} 年</p> : null}
      <ol
        className={`game-dates${data.oneYear ? " game-dates--one-year" : ""}`}
        aria-label={data.oneYear ? `${data.oneYear} 年的日期` : "观影日期"}
        style={{ "--steps": data.steps.length } as CSSProperties}
      >
        {data.steps.map(step => {
          const classes = [
            step.own ? "game-dates__own" : "",
            step.foldCount ? "film-dates__fold-edge" : "",
          ].filter(Boolean).join(" ") || undefined;
          return (
            <li key={step.key} className={classes}>
              <b>{step.label}</b>
              {step.date ? (
                <span className="game-dates__when">
                  {data.oneYear ? null : (
                    <strong className={`game-dates__year${step.repeatYear ? " game-dates__year--again" : ""}${step.date.first !== step.date.last ? " game-dates__year--span" : ""}`}>
                      {step.date.year.replace(" – ", "\u00a0– ")}<span className="visually-hidden"> 年</span>
                    </strong>
                  )}
                  <span className="game-dates__days">
                    {step.date.days.map((piece, index) => (
                      <span key={index}>{index ? " " : null}<span className="game-dates__piece">{piece}</span></span>
                    ))}
                  </span>
                </span>
              ) : <span className="game-dates__none">日期未记录</span>}
              {step.length ? <small>{step.length}</small> : null}
              {step.gap ? <em>{step.gap}</em> : null}
              {step.foldCount ? (
                <button
                  type="button"
                  className="film-dates__fold-pill"
                  aria-expanded={open}
                  onClick={() => setOpen(value => !value)}
                >
                  中间 {step.foldCount} 次重温 <span className="film-dates__fold-chev" aria-hidden="true">▾</span>
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
      {data.folded && open ? (
        <div className="film-dates__panel">
          <div className="film-dates__panel-head">
            <span>全部 {data.viewingCount} 次观看记录{data.totalSpan ? ` · 首刷至最近跨度 ${data.totalSpan}` : ""}</span>
            <button type="button" className="film-dates__panel-close" onClick={() => setOpen(false)}>收起 ▴</button>
          </div>
          <ol className="film-dates__grid">
            {data.allViewings.map(entry => (
              <li key={entry.index}>
                <span className="film-dates__idx">#{String(entry.index).padStart(2, "0")}</span>
                <b>{entry.label}</b>
                {entry.gap ? <small>{entry.gap}</small> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
