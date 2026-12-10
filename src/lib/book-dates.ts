import type { Book, ContentDocument, DateRange, TextRun } from "../../contracts/content.ts";
import { rangeLabel } from "./format.ts";
import { stripDate } from "./game-dates.ts";
import { bookReadingDays, progressWidth } from "./library.ts";

export interface BookJourneyReading {
  mode: "reading";
  startLabel: string;
  percent: number | null;
  progressWidth: string;
  endLabel: string;
}

export interface BookJourneyStep {
  key: string;
  label: string;
  date: { year: string; days: string[]; first: number; last: number };
  gap: string | null;
}

export interface BookJourneyFinished {
  mode: "dates";
  oneYear: number | null;
  steps: BookJourneyStep[];
}

export type BookJourneyData = BookJourneyReading | BookJourneyFinished;

/**
 * Full-width reading journey / progress data for a book's detail page (方案 1, 2026-12-10).
 * - "reading": open progress bar with start date, percentage, and pages read.
 * - "read" with dates: crisp 1- or 2-step timeline (`开始读 -> 用时 N 天 -> 读完`), sharing a single year when within one year.
 * - Wishlist or undated books return null so no empty journey card is drawn.
 */
export function bookJourneyData(
  item: Pick<Book, "status" | "readingDate" | "pagesRead" | "totalPages" | "progressPercent">,
  timeZone: string,
): BookJourneyData | null {
  const range = item.readingDate;
  if (item.status === "reading") {
    const startLabel = range ? (rangeLabel({ ...range, end: null }, timeZone) ?? "日期未记录") : "日期未记录";
    const width = progressWidth(item.progressPercent);
    const percent = width ? item.progressPercent : null;
    const pages = item.pagesRead !== null && item.totalPages !== null ? `${item.pagesRead} / ${item.totalPages} 页` : null;
    return {
      mode: "reading",
      startLabel,
      percent,
      progressWidth: width ?? "0%",
      endLabel: pages ?? (percent !== null ? `${percent}%` : "在读"),
    };
  }
  if (item.status !== "read" || !range) return null;
  const startDate = stripDate({ start: range.start, end: null, precision: range.precision }, timeZone);
  if (!startDate) return null;
  const endRange: DateRange | null = range.end ? { start: range.end, end: null, precision: range.precision } : null;
  const endDate = endRange ? stripDate(endRange, timeZone) : null;
  const days = bookReadingDays(range, timeZone);
  if (endDate && days) {
    const oneYear = startDate.first === endDate.first ? startDate.first : null;
    return {
      mode: "dates",
      oneYear,
      steps: [
        { key: "start", label: "开始读", date: startDate, gap: `用时 ${days} 天` },
        { key: "finish", label: "读完", date: endDate, gap: null },
      ],
    };
  }
  return {
    mode: "dates",
    oneYear: null,
    steps: [{ key: "finish", label: "读完", date: endDate ?? startDate, gap: null }],
  };
}

const plain = (runs: TextRun[]) => runs.map(run => run.text).join("").trim();

/**
 * Drops a redundant leading "读后感" heading when the review sits directly under the "读后感" tab,
 * keeping any heading that follows an epigraph or earlier paragraph untouched.
 */
export function bookReviewDocument(document: ContentDocument | null, inTab: boolean): ContentDocument | null {
  if (!inTab || !document?.blocks.length) return document;
  const first = document.blocks[0]!;
  if (first.type !== "heading" || plain(first.text) !== "读后感") return document;
  return {
    ...document,
    blocks: document.blocks.slice(1),
    toc: document.toc.filter(entry => entry.id !== first.id),
  };
}
