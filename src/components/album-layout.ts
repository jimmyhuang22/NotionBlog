import type { ContentBlock, ContentDocument, ImageAsset } from "../../contracts/content.ts";

/**
 * How an album's photos and covers are laid out, as plain functions: no DOM and no measuring. The server works out
 * the rows once for each of three container widths and writes them as shares of the row; album.css picks the set that
 * fits with container queries, so the wall is complete without scripts and never moves when they arrive.
 */

export type PhotoBlock = Extract<ContentBlock, { type: "image" }>;
type BandKey = "s" | "m" | "l";
/** `width` stands for the whole band; `gap` and `target` (the wanted row height) must match album.css. */
interface Band { key: BandKey; width: number; gap: number; target: number }
const BANDS: readonly Band[] = [
  { key: "s", width: 340, gap: 12, target: 205 },
  { key: "m", width: 640, gap: 16, target: 250 },
  { key: "l", width: 984, gap: 16, target: 300 },
];
const MOST_IN_ROW = 5;
/** Neither side of a photo that shares its row may be smaller than this at the band's width. */
const LEAST_SIDE = 60;
/** Wider than this a photo has a row of its own. */
const PANORAMA = 2.5;

/** A photo's place in one band: its share of the row without the gaps, the gaps in that row, and what the row leaves free after it. */
export interface Place { share: number; gaps: number; rest: number }
export interface WallPhoto {
  id: string; image: ImageAsset; caption: string;
  /** "第 3 张，共 12 张", without the total where the album is known to be incomplete. */
  position: string;
  ratio: number;
  places: Record<BandKey, Place>;
  /** An album of one or two photos: they stand at a comfortable height instead of making a wall. */
  few: boolean;
}

/** Width over height, held between 0.5 and 4; a size that is missing or makes no sense counts as 4:3. */
export function photoRatio(width: number | null, height: number | null): number {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) return 4 / 3;
  return Math.min(4, Math.max(0.5, width / height));
}

const sum = (ratios: readonly number[]) => ratios.reduce((total, ratio) => total + ratio, 0);
const rowHeight = (ratios: readonly number[], band: Band) => (band.width - band.gap * (ratios.length - 1)) / sum(ratios);
const mayShare = (ratios: readonly number[], height: number) =>
  height >= LEAST_SIDE && Math.min(...ratios) * height >= LEAST_SIDE && Math.max(...ratios) <= PANORAMA;

/** One row as places; `height` below the full-width height leaves the end of the row free. */
function rowPlaces(ratios: readonly number[], height: number, band: Band): Place[] {
  const gaps = ratios.length - 1, room = band.width - band.gap * gaps;
  // Rounded down, so shares can never add up to more than the row.
  const down = (value: number) => Math.floor(value * 1e6) / 1e6;
  const shares = ratios.map(ratio => down(Math.min(1, ratio * height / room)));
  const free = down(Math.max(0, 1 - sum(shares)));
  return shares.map((share, index) => ({ share, gaps, rest: index === gaps ? free : 0 }));
}

/** The row breaks that keep every row closest to the wanted height, in reading order. */
function wallPlaces(ratios: readonly number[], band: Band): Place[] {
  const best = [0], from = [0];
  for (let end = 1; end <= ratios.length; end++) {
    best[end] = Infinity;
    from[end] = end - 1;
    for (let start = Math.max(0, end - MOST_IN_ROW); start < end; start++) {
      const row = ratios.slice(start, end), height = rowHeight(row, band);
      if (row.length > 1 && !mayShare(row, height)) continue;
      const cost = end === ratios.length && height > band.target * 1.4 ? 0.5 : Math.log(height / band.target) ** 2;
      if (best[start]! + cost < best[end]!) { best[end] = best[start]! + cost; from[end] = start; }
    }
  }
  const rows: Place[][] = [];
  for (let end = ratios.length; end > 0; end = from[end]!) {
    const row = ratios.slice(from[end]!, end), height = rowHeight(row, band);
    const panorama = row.length === 1 && row[0]! > PANORAMA;
    // A row that would stand too tall is not stretched: it keeps near the wanted height and starts at the left.
    rows.unshift(rowPlaces(row, !panorama && height > band.target * 1.4 ? band.target * 1.15 : height, band));
  }
  return rows.flat();
}

function fewPlaces(ratios: readonly number[], band: Band): Place[] {
  const together = ratios.length > 1 && mayShare(ratios, rowHeight(ratios, band));
  const rows = together ? [ratios] : ratios.map(ratio => [ratio]);
  return rows.flatMap(row => rowPlaces(row, Math.min(rowHeight(row, band), Math.max(band.target * 1.15, 560)), band));
}

/** Every image of a body in the order the page shows it, whatever it sits in. */
function photosIn(blocks: readonly ContentBlock[]): PhotoBlock[] {
  return blocks.flatMap(block => {
    switch (block.type) {
      case "image": return [block];
      case "list": return block.items.flatMap(item => photosIn(item.children));
      case "callout": case "toggle": return photosIn(block.children);
      case "columns": return block.columns.flatMap(column => photosIn(column.blocks));
      default: return [];
    }
  });
}

/** Numbers a whole album's photos first, then lays out one group of neighbouring photos at a time. */
export function albumWall(document: ContentDocument | null): (group: readonly PhotoBlock[]) => WallPhoto[] {
  const all = photosIn(document?.blocks ?? []);
  const order = new Map(all.map((block, index) => [block, index + 1]));
  const total = document?.completeness === "complete" ? `，共 ${all.length} 张` : "";
  const few = all.length <= 2;
  return group => {
    const ratios = group.map(({ image }) => photoRatio(image.width, image.height));
    const bands = BANDS.map(band => (few ? fewPlaces : wallPlaces)(ratios, band));
    return group.map((block, index) => ({
      id: block.id, image: block.image, few, ratio: ratios[index]!,
      caption: block.caption.map(run => run.text).join("").trim(),
      position: `第 ${order.get(block) ?? index + 1} 张${total}`,
      places: { s: bands[0]![index]!, m: bands[1]![index]!, l: bands[2]![index]! },
    }));
  };
}

/** The `sizes` of a photo: its share of the row at the window widths where the wall is in each band (page margins 18 and 28). */
export function wallSizes({ s, m, l }: WallPhoto["places"]): string {
  const width = (window: string, { share, gaps }: Place, gap: number) => `calc((${window} - ${gaps * gap}px) * ${share})`;
  return `(min-width: 1040px) ${width("984px", l, 16)}, (min-width: 816px) ${width("100vw - 56px", l, 16)}, (min-width: 576px) ${width("100vw - 56px", m, 16)}, ${width("100vw - 36px", s, 12)}`;
}

/** The columns of a cover holding two or three pictures: the first picture's shape decides how much room it takes. */
export function coverColumns(ratios: readonly number[]): number[] {
  if (ratios.length === 2) return ratios.map(ratio => Math.round(Math.max(0.6, Math.min(1.6, ratio)) * 100) / 100);
  if (ratios.length < 3) return [1];
  const [first = 1] = ratios;
  return first > 1.2 ? [2, 1] : first < 0.9 ? [1, 1] : [1.45, 1];
}

/**
 * The `sizes` of one picture in a 3:2 cover. The picture is cropped to its cell, so where the cell is the taller of
 * the two the file has to be wider than the cell. `lead` is the wide first card (62% of the page from 800 up).
 */
export function coverSizes(ratios: readonly number[], index: number, lead: boolean): string {
  const columns = coverColumns(ratios), column = ratios.length === 1 || index === 0 ? 0 : 1;
  const width = columns[column]! / sum(columns), height = (ratios.length === 3 && index > 0 ? 0.5 : 1) * 2 / 3;
  const need = Math.ceil(Math.max(width, height * ratios[index]!) * 1000) / 1000;
  return `(min-width: 800px) ${Math.ceil((lead ? 610 : 477) * need)}px, (min-width: 641px) calc((50vw - 43px) * ${need}), calc((100vw - 36px) * ${need})`;
}
