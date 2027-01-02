"use client";

import { useEffect, useRef, useState } from "react";
import type { PagingProblem } from "./use-paged-list";

export interface Paging { hasMore: boolean; pending: boolean; problem: PagingProblem; held: boolean; loadMore(): void | Promise<void>; retry?(): void }

/** How long a page may take before the reader is told it is slow and offered a fresh try (S12). */
const SLOW_MS = 8000;

/**
 * Whether the next page is asked for by itself as the reader nears the end. On since library covers
 * have 400px previews on the live site (checked 2026-10-17: 74 of 75 first-page covers, the other an
 * original smaller than a preview). Switching it off brings back the plain button everywhere; see
 * docs/decisions/2026-10-17-scroll-loading-on.md.
 */
const LOADS_BY_ITSELF: boolean = true;

/**
 * How far ahead of the end the next page is asked for: about one and a half screens (at least 1200px),
 * so it is usually there before the reader reaches the end (F36). Pictures still load lazily.
 */
const ahead = () => Math.max(1200, Math.round(1.5 * (typeof window === "undefined" ? 800 : window.innerHeight)));

/**
 * The end of a paged list. With LOADS_BY_ITSELF on, the next page is asked for as the reader nears
 * it, one page at a time; that stops after a failure, a restart or a page that added nothing. The
 * control is then a plain button, which is also what the keyboard and a browser without the observer
 * use, and what every reader gets while LOADS_BY_ITSELF is off.
 */
export function ListTail({ className, paging, label, status, end }: {
  className: string; paging: Paging;
  /** What the control says while it waits to be reached or pressed, e.g. "加载更早的内容". */
  label: string;
  /** How much is shown, or what went wrong; announced to screen readers. */
  status: string;
  /** Said in place of the control once everything is shown. */
  end?: string;
}) {
  const { hasMore, pending, problem, held, loadMore, retry } = paging;
  // The wait on show: a round begins each time a page is asked for or arrives, and with each press on
  // "重新加载" (which keeps the list pending, so the wait must start again by itself); `slow` is set once the
  // round has taken SLOW_MS. A new round starts unmarked, so a slow page never makes the next one look slow.
  const [wait, setWait] = useState({ pending, round: 0, slow: false });
  if (wait.pending !== pending) setWait({ pending, round: wait.round + 1, slow: false });
  useEffect(() => {
    if (!pending) return;
    const round = wait.round;
    const timer = setTimeout(() => setWait(current => current.round === round ? { ...current, slow: true } : current), SLOW_MS);
    return () => clearTimeout(timer);
  }, [pending, wait.round]);
  const slow = pending && wait.slow;
  const mark = useRef<HTMLDivElement>(null);
  const load = useRef(loadMore);
  useEffect(() => { load.current = loadMore; });

  const loadedPastTail = useRef(false);
  const auto = LOADS_BY_ITSELF && hasMore && !problem && !held;
  useEffect(() => {
    const target = mark.current;
    if (!auto || pending || !target) return;

    // A jump can skip the observer's entire range, or land before it sees
    // the previous page move the tail away. Check the final position too.
    let active = true;
    let frame: number | null = null;
    const check = () => {
      frame = null;
      const { top, bottom } = target.getBoundingClientRect();
      // Scroll anchoring can keep a long footer in view after every append.
      // Allow one catch-up page until the tail comes back into reach.
      if (bottom >= 0) loadedPastTail.current = false;
      if (loadedPastTail.current || top > window.innerHeight + ahead()) return;
      loadedPastTail.current = bottom < 0;
      void load.current();
    };
    check();
    if (typeof IntersectionObserver === "undefined") return;

    const schedule = () => {
      if (active && frame === null) frame = window.requestAnimationFrame(check);
    };
    const observer = new IntersectionObserver(schedule, { rootMargin: `0px 0px ${ahead()}px 0px` });
    observer.observe(target);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [auto, pending]);

  return (
    <div ref={mark} className={className}>
      {hasMore
        // Not the disabled attribute: a button that loses it mid-press would drop the keyboard's place in the page.
        ? <button type="button" className={auto ? "list-tail__auto" : "pill-button"} onClick={() => void loadMore()} aria-disabled={pending}>{pending ? "正在加载…" : problem ? "重试加载" : label}</button>
        : end ? <span className="list-tail__end">{end}</span> : null}
      {slow ? (
        <span className="list-tail__slow" aria-live="polite">
          加载得有点慢
          <button type="button" className="list-tail__retry" onClick={() => { setWait(current => ({ ...current, round: current.round + 1, slow: false })); (retry ?? (() => void loadMore()))(); }}>重新加载</button>
        </span>
      ) : null}
      <span role="status">{status}</span>
    </div>
  );
}
