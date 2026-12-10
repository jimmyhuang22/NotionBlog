"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { LinkPending } from "./link-pending";
import { recordWall } from "./game-wall-motion";
import { Segments } from "./scrolling-segments";

export interface MovieStatusChoice { value: string; label: string; href: string }
export interface MovieYearChoice { value: string | null; label: string; count: number; href: string }

/**
 * Toolbar and floating glass dock for the movies list (aligned with GameTools, 2026-12-08): written status tabs
 * ("看过" / "想看") aligned with the poster wall, paired on dated views with a lifted sliding year strip and sort
 * toggle. Scrolling past the toolbar brings up a compact glass dock at the bottom of the screen (hidden over footer).
 */
export function MovieTools({ statuses, current, years, year, sort, unit = "部" }: {
  statuses: MovieStatusChoice[];
  current: string;
  years: MovieYearChoice[] | null;
  year: string | null;
  sort?: ReactNode;
  unit?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [docked, setDocked] = useState(false);
  const [atFooter, setAtFooter] = useState(false);

  useEffect(() => {
    const element = row.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const watch = new IntersectionObserver(([entry]) => setDocked(!entry!.isIntersecting && entry!.boundingClientRect.top < 0));
    watch.observe(element);
    const footer = document.querySelector(".site-footer");
    const watchFooter = footer ? new IntersectionObserver(entries => setAtFooter(entries.at(-1)!.isIntersecting)) : null;
    if (footer) watchFooter?.observe(footer);
    return () => { watch.disconnect(); watchFooter?.disconnect(); };
  }, []);

  const showDock = docked && !atFooter;

  const onPress = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a[href]");
    if (!link || link.hasAttribute("aria-current") || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    recordWall();
  };

  const toList = (event: MouseEvent<HTMLDivElement>) => {
    onPress(event);
    if (!(event.target as Element).closest("a[href]") || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const element = row.current;
    if (!element) return;
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
    const top = element.getBoundingClientRect().top + window.scrollY - header - 16;
    if (window.scrollY > top) window.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const statusLinks = statuses.map(choice => (
    <Link key={choice.value} href={choice.href} scroll={false} aria-current={choice.value === current ? "true" : undefined}>
      {choice.label}<LinkPending />
    </Link>
  ));

  const yearLinks = years?.map(choice => (
    <Link key={choice.value ?? "all"} href={choice.href} scroll={false} title={`${choice.count} ${unit}`} aria-current={choice.value === year ? "true" : undefined}>
      <span className="movie-tools__label">
        <span className="movie-tools__name">{choice.label}</span>
        {choice.value !== null ? <small className="movie-tools__count">{choice.count}<span className="visually-hidden"> {unit}</span></small> : null}
      </span>
      <LinkPending />
    </Link>
  ));

  return (
    <>
      <div ref={row} className="movie-tools" onClickCapture={onPress}>
        <Segments label="按状态筛选" current={current} variant="tabs">{statusLinks}</Segments>
        {yearLinks || sort ? (
          <div className="movie-tools__right">
            {yearLinks ? <Segments label="按年份浏览" current={year ?? "all"} scroll variant="lift">{yearLinks}</Segments> : null}
            {sort}
          </div>
        ) : null}
      </div>
      <div className="movie-dock" data-up={showDock ? "" : undefined} inert={!showDock} onClickCapture={toList}>
        <div className="movie-dock__statuses"><Segments label="按状态筛选" current={current}>{statusLinks}</Segments></div>
        {yearLinks ? (
          <>
            <span className="movie-dock__rule" aria-hidden="true" />
            <Segments label="按年份浏览" current={year ?? "all"} scroll variant="lift">{yearLinks}</Segments>
          </>
        ) : null}
      </div>
    </>
  );
}
