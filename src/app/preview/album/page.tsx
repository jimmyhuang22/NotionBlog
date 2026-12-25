import "@/app/photos/album.css";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AlbumCard } from "@/components/album-grid";
import { albumWall } from "@/components/album-layout";
import { AlbumPager, type AlbumNeighbour } from "@/components/album-pager";
import { PhotoWall } from "@/components/album-photo";
import { RichDocumentBody } from "@/components/rich-document";
import { albumMeta } from "@/lib/album";
import { getContentProvider } from "@/lib/content";
import type { Album, ContentBlock, ContentDocument, ImageAsset } from "../../../../contracts/content.ts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "相册预览" };

const LONG_TITLE = "Pneumonoultramicroscopicsilicovolcanoconiosis-and-a-Very-Long-Fictional-Album-Name-Without-Any-Spaces 2026";
const LONG_CAPTION = "虚构的长说明：清晨沿着并不存在的海岸走了很久，风把帽子吹走了两次，第三次索性拿在手里。".repeat(5) + LONG_TITLE;

/** A drawn picture of exactly this shape, with a frame and a diagonal that show at once if any of it is cut off. */
function drawn(name: string, width: number, height: number): string {
  const hue = (name.length * 47 + width + height * 3) % 360, line = Math.max(6, Math.min(width, height) / 40);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="hsl(${hue} 45% 72%)"/><path d="M0 ${height}L${width} 0" stroke="hsl(${hue} 45% 56%)" stroke-width="${line}"/><rect x="${line}" y="${line}" width="${width - line * 2}" height="${height - line * 2}" fill="none" stroke="hsl(${hue} 50% 32%)" stroke-width="${line}"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="${Math.min(width, height) / 5}" fill="hsl(${hue} 60% 22%)">${name}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const picture = (name: string, width: number, height: number, known: { width: number | null; height: number | null } = { width, height }): ImageAsset =>
  ({ id: `demo-${name}`, src: drawn(name, width, height), alt: "", ...known });
/** An address of the form self-hosted pictures have, with nothing behind it. */
const missing = (n: number): ImageAsset => ({ id: `demo-missing-${n}`, src: `/media/v2/a1.${n.toString(16).padStart(64, "0")}`, alt: "", width: 2400, height: 1600 });

const photo = (image: ImageAsset, caption = ""): ContentBlock => ({ id: `block-${image.id}`, type: "image", image, caption: caption ? [{ text: caption }] : [] });
const words = (id: string, text: string): ContentBlock => ({ id, type: "paragraph", text: [{ text }] });
const body = (blocks: ContentBlock[], completeness: ContentDocument["completeness"] = "complete"): ContentDocument => ({ blocks, toc: [], completeness });

const SHAPES: readonly (readonly [number, number])[] = [[1600, 1067], [1067, 1600], [1600, 1200], [1200, 1200], [1600, 900], [900, 1600], [1600, 1067], [1200, 1600], [2000, 1000], [1600, 1067], [1067, 1600], [1600, 1200]];
const shapes = (count: number) => SHAPES.slice(0, count).map(([width, height], index) => photo(picture(`${index + 1}`, width, height), index % 3 === 1 ? "" : `虚构照片 ${index + 1}`));

const album = (id: string, title: string, photoCount: number | null, summary: string | null = null): Album => ({
  id: `demo-${id}`, kind: "album", slug: id, href: "/preview/album?case=wall", title, summary, tags: [], cover: null, updatedAt: null,
  date: { start: "2026-05-04", end: null, precision: "date" }, photoCount,
});

interface Case { label: string; note: string; document?: ContentDocument | null; title?: string; adjacent?: { newer: AlbumNeighbour | null; older: AlbumNeighbour | null } }
const link = (title: string, cover: ImageAsset | null): AlbumNeighbour => ({ title, href: "/preview/album?case=wall", cover });

const cases: Record<string, Case> = {
  covers: { label: "封面", note: "三张、两张、一张、没有封面、没有照片、断图、超长标题。正式列表目前每本只有一张封面。" },
  plain: { label: "首本无封面", note: "第一本没有封面时不放大。" },
  wall: { label: "12 张", note: "常见比例，有说明和无说明交替。", document: body(shapes(12)), adjacent: { newer: link("虚构的上一本", picture("上", 1600, 1067)), older: link("虚构的下一本", picture("下", 1067, 1600)) } },
  one: { label: "1 张", note: "唯一一张竖图，同时是第一本。", document: body([photo(picture("竖", 1200, 1600), "只有这一张")]), adjacent: { newer: null, older: link("没有封面的下一本", null) } },
  two: { label: "2 张", note: "一横一竖。", document: body(shapes(2)), adjacent: { newer: link("没有封面的上一本", null), older: null } },
  extreme: { label: "极端比例", note: "5:1、10:1、1:4、1:10 都完整显示。", document: body([
    photo(picture("5:1", 3000, 600), "五比一"), ...shapes(3), photo(picture("1:4", 500, 2000), "一比四"), photo(picture("10:1", 4000, 400), "十比一"),
    photo(picture("1:10", 300, 3000), "一比十"), ...shapes(5).slice(3),
  ]) },
  unknown: { label: "缺宽高", note: "宽高为 null 或 0 时按 4:3 留位，图片完整显示。", document: body([
    ...shapes(2), photo(picture("null", 1067, 1600, { width: null, height: null }), "宽高未知"), photo(picture("0", 1600, 900, { width: 0, height: 0 }), "宽高为零"),
    photo(picture("半", 1600, 1067, { width: 1600, height: null }), "只有宽度"), photo(picture("三", 1600, 1067)),
  ]) },
  broken: { label: "一张断图", note: "第三张读不到，其余不受影响。", document: body([...shapes(2), photo(missing(1), "这张读不到"), ...shapes(6).slice(2)]) },
  lost: { label: "全部断图", note: "全部读不到，翻本的封面也是。", document: body([1, 2, 3, 4, 5].map(n => photo(missing(n), n === 2 ? "" : `读不到的照片 ${n}`))), adjacent: { newer: link("封面读不到的上一本", missing(8)), older: link("封面读不到的下一本", missing(9)) } },
  long: { label: "长文字", note: "超长英文标题和很长的说明。", title: LONG_TITLE, document: body([photo(picture("长", 1600, 1067), LONG_CAPTION), ...shapes(4).slice(1)]), adjacent: { newer: link(LONG_TITLE, picture("上", 1600, 1067)), older: link(LONG_TITLE, null) } },
  mixed: { label: "混排", note: "文字断开分组。只含图片的分栏并入照片墙，图文混排的分栏和折叠块里各自成组，序号仍按整本计。", document: body([
    ...shapes(3), words("text-1", "一段虚构的文字，把照片分成两组。"),
    { id: "columns-1", type: "columns", columns: [{ ratio: null, blocks: [photo(picture("左", 1600, 1067), "左栏")] }, { ratio: null, blocks: [photo(picture("右", 1067, 1600), "右栏")] }] }, photo(picture("后", 1600, 1200), "分栏之后"),
    { id: "columns-2", type: "columns", columns: [{ ratio: null, blocks: [words("text-2", "左边是文字。")] }, { ratio: null, blocks: [photo(picture("混", 1600, 1067), "混排"), photo(picture("排", 1067, 1600))] }] },
    { id: "toggle-1", type: "toggle", title: [{ text: "收起的照片" }], children: [photo(picture("甲", 1600, 1067), "折叠块里"), photo(picture("乙", 1200, 1200))] },
  ]) },
  partial: { label: "正文不全", note: "总数不可靠，照片名称里只写第几张。", document: body(shapes(4), "partial") },
  empty: { label: "空相册", note: "没有照片，标题只出现一次。", document: body([]) },
  unread: { label: "正文未加载", note: "正文暂时读不到。", document: null },
};

const three = [picture("一", 1600, 1067), picture("二", 1200, 1200), picture("三", 1067, 1600)];
const cards: readonly (readonly [Album, readonly ImageAsset[]])[] = [
  [album("three", "三张封面", 24, "虚构的简介，只在宽屏的首本大卡上出现。"), three], [album("two", "两张封面", 2), three.slice(0, 2)], [album("single", "一张封面", 1), three.slice(2)],
  [album("tall", "竖图打头的三张", 9), [three[2]!, three[0]!, three[1]!]], [album("none", "没有封面", null), []], [album("empty", "空相册", 0), []],
  [album("part", "三张里断了一张", 12), [three[0]!, missing(11), three[1]!]], [album("all", "封面全部读不到", 8), [missing(12)]], [album("long", LONG_TITLE, 3), three.slice(0, 1)],
];

type Props = { searchParams: Promise<{ case?: string }> };

/**
 * The albums' edge cases with fictional pictures, one at a time, drawn by the real components. The demo data has
 * no missing sizes, broken pictures, extreme shapes or covers of several pictures. Exists only while the site runs
 * on demo data.
 */
export default async function AlbumPreviewPage({ searchParams }: Props) {
  if (getContentProvider() !== "mock") notFound();
  const key = (await searchParams).case ?? "covers";
  const chosen = Object.hasOwn(cases, key) ? cases[key] : undefined;
  if (!chosen) notFound();
  let content: ReactNode;
  if (chosen.document === undefined) {
    const shown = key === "plain" ? [cards[4]!, ...cards.slice(0, 2)] : cards;
    content = (
      <div className="wrap">
        <header className="page-head"><h1>相册</h1></header>
        <ul className="album-list">{shown.map(([item, covers], index) => <li key={item.id}><AlbumCard album={item} covers={covers} timeZone="UTC" lead={index === 0} /></li>)}</ul>
      </div>
    );
  } else {
    const wall = albumWall(chosen.document), title = chosen.title ?? `[演示] ${chosen.label}`;
    content = (
      <div className="wrap" key={key}>
        <nav className="crumbs album-crumbs" aria-label="面包屑"><Link href="/preview/album" prefetch={false}>相册</Link><span aria-hidden="true">›</span><span aria-current="page">{title}</span></nav>
        <header className="album-head"><h1>{title}</h1><p>{albumMeta(album(key, title, null), "UTC")}</p></header>
        <div className="album-body">
          <RichDocumentBody document={chosen.document} emptyText="这个相册还没有照片。" viewer="album" renderPhotos={photos => <PhotoWall photos={wall(photos)} />} />
        </div>
        <AlbumPager id={`demo-${key}`} adjacent={chosen.adjacent} />
      </div>
    );
  }
  return (
    <>
      <nav className="wrap" aria-label="演示情形" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", paddingTop: 16 }}>
        <span className="tag tag--sky">演示内容</span>
        {Object.entries(cases).map(([name, entry]) => (
          <Link key={name} prefetch={false} href={`/preview/album?case=${name}`} className="tag" aria-current={name === key ? "page" : undefined} style={name === key ? { outline: "2px solid var(--ink)" } : undefined}>{entry.label}</Link>
        ))}
        <span style={{ flexBasis: "100%", color: "var(--muted)", fontSize: "var(--text-sm)" }}>{chosen.note}</span>
      </nav>
      {content}
    </>
  );
}
