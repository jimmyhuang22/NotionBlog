import type { ContentBlock, ImageAsset } from "../../contracts/content.ts";
import { readBilibiliVideoLink } from "../../src/lib/bilibili-video.ts";
import { sanitizePublicText } from "../../src/server/notion/public-text.ts";
import type { HostBudget } from "./host-budget.ts";

interface StatusVideoMetadata {
  title: string;
  durationSeconds: number | null;
  coverUrl: string | null;
}

export type ReadStatusVideo = (href: string, signal: AbortSignal) => Promise<StatusVideoMetadata | null>;
const MAX_METADATA_BYTES = 256 * 1024;
const MAX_VIDEO_BLOCKS = 12;

function coverUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !/^i[0-2]\.hdslb\.com$/u.test(url.hostname) ||
        url.port || url.username || url.password || !/^\/bfs\/archive\/[a-zA-Z0-9._-]+$/u.test(url.pathname)) return null;
    return `https://${url.hostname}${url.pathname}`;
  } catch { return null; }
}

/** Use the fixed public endpoint, never request a URL entered in a bookmark. */
export function createStatusVideoReader(budget: HostBudget, fetcher = fetch): ReadStatusVideo {
  return async (href, signal) => {
    const video = readBilibiliVideoLink(href);
    if (!video) return null;
    budget.charge("sourceRequests", 1);
    const bounded = AbortSignal.any([signal, budget.signal, AbortSignal.timeout(5000)]);
    try {
      const response = await fetcher(`https://api.bilibili.com/x/web-interface/view?bvid=${video.id}`, {
        redirect: "error", signal: bounded, headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.bilibili.com/" },
      });
      if (!response.ok || !response.body) { await response.body?.cancel(); return null; }
      const reader = response.body.getReader(), chunks: Uint8Array[] = [];
      let bytes = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          budget.observe("sourceBytes", value.byteLength);
          bytes += value.byteLength;
          if (bytes > MAX_METADATA_BYTES) return null;
          chunks.push(value);
        }
      } finally { await reader.cancel().catch(() => {}); }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (data?.code !== 0 || data.data?.bvid !== video.id || typeof data.data.title !== "string") return null;
      const title = sanitizePublicText(data.data.title).trim();
      if (!title || title.length > 500) return null;
      const part = Number(new URL(video.href).searchParams.get("p") ?? 1);
      const duration = Array.isArray(data.data.pages) ? data.data.pages.find((entry: { page?: number } | null) => entry?.page === part)?.duration : null;
      const seconds = duration ?? (part === 1 ? data.data.duration : null);
      return { title, durationSeconds: Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null, coverUrl: coverUrl(data.data.pic) };
    } catch {
      signal.throwIfAborted();
      budget.guard();
      return null;
    }
  };
}

type VideoBlock = Extract<ContentBlock, { type: "bookmark" | "embed" }>;

function videoHref(block: ContentBlock) {
  return block.type === "bookmark" || block.type === "embed" ? readBilibiliVideoLink(block.url)?.href : undefined;
}

/** Only decorate top-level status links. Nested links retain their original document behavior. */
export async function prepareStatusVideoBlocks(blocks: ContentBlock[], options: {
  read: ReadStatusVideo;
  prepareCover(block: VideoBlock, url: string): Promise<ImageAsset | null>;
  reuseCover(cover: ImageAsset): boolean;
  previous?: ContentBlock[];
  signal: AbortSignal;
}): Promise<ContentBlock[]> {
  let left = MAX_VIDEO_BLOCKS;
  const previous = new Map(options.previous?.map(block => [block.id, block]));
  const metadata = new Map<string, StatusVideoMetadata | null>();
  const result: ContentBlock[] = [];
  for (const block of blocks) {
    options.signal.throwIfAborted();
    const href = videoHref(block);
    if (!href || !left || (block.type !== "bookmark" && block.type !== "embed")) { result.push(block); continue; }
    left--;
    const old = previous.get(block.id);
    const cached = old && (old.type === "bookmark" || old.type === "embed") && videoHref(old) === href && old.videoPreview ? old : null;
    if (cached?.videoPreview?.cover && options.reuseCover(cached.videoPreview.cover)) {
      result.push({ ...block, title: cached.title, url: href, videoPreview: cached.videoPreview });
      continue;
    }
    if (!metadata.has(href)) metadata.set(href, await options.read(href, options.signal));
    const current = metadata.get(href);
    const title = current?.title ?? cached?.title;
    if (!title) { result.push(block); continue; }
    const cover = current?.coverUrl ? await options.prepareCover(block, current.coverUrl) : null;
    options.signal.throwIfAborted();
    result.push({ ...block, title, url: href,
      videoPreview: { cover, durationSeconds: current?.durationSeconds ?? cached?.videoPreview?.durationSeconds ?? null } });
  }
  return result;
}
