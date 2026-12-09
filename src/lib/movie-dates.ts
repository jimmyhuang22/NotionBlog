import type { DateRange, Movie } from "../../contracts/content.ts";
import { rangeLabel } from "./format.ts";
import { dateStripNotes, stripDate } from "./game-dates.ts";

const TOP250_RE = /^豆瓣\s*top\s*250$/iu;

export interface FilmDetailMeta {
  kindLabel: string;
  genres: string[];
  isTop250: boolean;
  statusText: string;
  viewingCount: number;
}

/**
 * Film detail hero metadata derived once so no tag or status is duplicated across the page.
 * Keeps all non-TOP250 genre tags intact for the eyebrow line and promotes TOP 250 to its gold badge.
 */
export function filmDetailMeta(item: Pick<Movie, "mediaType" | "tags" | "status">, viewingCount: number): FilmDetailMeta {
  const isTop250 = item.tags.some(tag => TOP250_RE.test(tag.trim()));
  const genres = item.tags.filter(tag => !TOP250_RE.test(tag.trim()));
  const kindLabel = item.mediaType || "电影";
  const statusText = item.status === "wishlist"
    ? "想看"
    : item.status === "watched"
      ? (viewingCount > 1 ? `看过 ${viewingCount} 次` : "看过")
      : "状态未记录";
  return { kindLabel, genres, isTop250, statusText, viewingCount };
}

export interface FilmTimelineStep {
  key: string;
  label: string;
  date: { year: string; days: string[]; first: number; last: number } | null;
  repeatYear: boolean;
  own: boolean;
  length: string | null;
  gap: string | null;
  foldCount?: number;
}

export interface FilmViewingLogEntry {
  index: number;
  label: string;
  gap: string | null;
}

export interface FilmTimelineData {
  folded: boolean;
  oneYear: number | null;
  steps: FilmTimelineStep[];
  viewingCount: number;
  totalSpan: string | null;
  allViewings: FilmViewingLogEntry[];
}

/**
 * Builds the movie detail timeline from release date + oldest-first viewings.
 * - Up to 5 total nodes (e.g. release + 1..4 viewings): flat horizontal strip with gaps.
 * - 6+ total nodes (e.g. 5/6/20 rewatches): folds intermediate viewings into an expandable viewing log
 *   while keeping the spine clean (`上映 -> 第 1 刷 -> [中间 N 次重温] -> 第 K 刷（最近）`).
 */
export function filmTimelineData(
  item: Pick<Movie, "mediaType" | "releaseDate" | "status">,
  viewings: DateRange[],
  timeZone: string,
): FilmTimelineData | null {
  const release = item.releaseDate && stripDate(item.releaseDate, timeZone)
    ? { key: "release", label: item.mediaType === "剧集" ? "首播" : "上映", range: item.releaseDate, own: false }
    : null;
  const validViewings = item.status === "wishlist"
    ? []
    : viewings.filter(range => !!stripDate(range, timeZone));

  // Wishlist with no release date has no timeline dates to display.
  if (!release && !validViewings.length) {
    if (item.status === "wishlist") return null;
    return {
      folded: false,
      oneYear: null,
      steps: [{ key: "watched-unknown", label: "看过", date: null, repeatYear: false, own: true, length: null, gap: null }],
      viewingCount: 0,
      totalSpan: null,
      allViewings: [],
    };
  }

  const withRepeatYear = (steps: Omit<FilmTimelineStep, "repeatYear">[], oneYear: number | null): FilmTimelineStep[] => {
    let previousYear: number | null = null;
    return steps.map(step => {
      const repeatYear = !oneYear && !!step.date && step.date.first === previousYear;
      if (step.date) previousYear = step.date.last;
      return { ...step, repeatYear };
    });
  };

  const totalNodes = (release ? 1 : 0) + (validViewings.length || (item.status === "wishlist" ? 0 : 1));

  // Folded mode for 5+ rewatches (6+ total nodes) so 5, 6, or 20 viewings never crowd the horizontal track.
  if (totalNodes > 5 && validViewings.length >= 4) {
    const first = validViewings[0]!;
    const last = validViewings.at(-1)!;
    const midCount = validViewings.length - 2;
    const spineRanges: DateRange[] = [...(release ? [release.range] : []), first, last];
    const spineNotes = dateStripNotes(spineRanges, timeZone);
    const viewingNotes = dateStripNotes(validViewings, timeZone);
    const spanBetween = dateStripNotes([first, last], timeZone)[0]?.gap ?? null;
    const totalSpan = spanBetween ? spanBetween.replace(/后$/u, "") : null;

    const steps: Omit<FilmTimelineStep, "repeatYear">[] = [];
    let offset = 0;
    if (release) {
      steps.push({
        key: "release",
        label: release.label,
        date: stripDate(release.range, timeZone),
        own: false,
        length: spineNotes[0]!.length,
        gap: spineNotes[0]!.gap,
      });
      offset = 1;
    }
    steps.push({
      key: "viewing-first",
      label: "第 1 刷",
      date: stripDate(first, timeZone),
      own: true,
      length: spineNotes[offset]!.length,
      gap: null,
      foldCount: midCount,
    });
    steps.push({
      key: "viewing-last",
      label: `第 ${validViewings.length} 刷（最近）`,
      date: stripDate(last, timeZone),
      own: true,
      length: spineNotes[offset + 1]!.length,
      gap: null,
    });

    const allViewings: FilmViewingLogEntry[] = validViewings.map((range, index) => {
      const prevGap = index > 0 ? viewingNotes[index - 1]!.gap : null;
      const formattedGap = index === 0
        ? "首刷"
        : prevGap === "同一天"
          ? "同日"
          : prevGap
            ? `+${prevGap.replace(/后$/u, "")}`
            : null;
      return {
        index: index + 1,
        label: rangeLabel(range, timeZone) ?? range.start.slice(0, 10),
        gap: formattedGap,
      };
    });

    return {
      folded: true,
      oneYear: null,
      steps: withRepeatYear(steps, null),
      viewingCount: validViewings.length,
      totalSpan,
      allViewings,
    };
  }

  // Standard flat horizontal timeline (<= 5 total nodes).
  const rawSteps: { key: string; label: string; range: DateRange | null; own: boolean }[] = [];
  if (release) rawSteps.push(release);
  if (validViewings.length) {
    validViewings.forEach((range, index) => {
      rawSteps.push({
        key: `viewing-${index + 1}`,
        label: validViewings.length > 1 ? `第 ${index + 1} 刷` : "看过",
        range,
        own: true,
      });
    });
  } else if (item.status !== "wishlist") {
    rawSteps.push({ key: "watched-unknown", label: "看过", range: null, own: true });
  }

  const notes = dateStripNotes(rawSteps.map(step => step.range), timeZone);
  const dates = rawSteps.map(step => step.range ? stripDate(step.range, timeZone) : null);
  const known = dates.filter((date): date is NonNullable<typeof date> => date !== null);
  const oneYear = known.length > 1 && known.every(date => date.first === known[0]!.first && date.last === known[0]!.first)
    ? known[0]!.first
    : null;

  return {
    folded: false,
    oneYear,
    steps: withRepeatYear(rawSteps.map((step, index) => ({
      key: step.key,
      label: step.label,
      date: dates[index]!,
      own: step.own,
      length: notes[index]!.length,
      gap: notes[index]!.gap,
    })), oneYear),
    viewingCount: validViewings.length,
    totalSpan: null,
    allViewings: [],
  };
}
