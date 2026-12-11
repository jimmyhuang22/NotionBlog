"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { ContentDocument, StatusEntry } from "../../contracts/content.ts";
import { BrowserDocumentBody } from "./browser-document";
import { ContentImage } from "./content-image";
import { LightboxProvider } from "./lightbox";
import { readingLength, trimRuns } from "../lib/text-runs.ts";
import { closeLate, createSizeMotion } from "../lib/size-motion.ts";
import { holdScrollAnchor, releaseAfter } from "../lib/scroll-anchor.ts";
import { scrollAlong, type Timed } from "../lib/scroll-along.ts";
import { RichText } from "./rich-text";
import { useTypesetInline } from "./typeset-inline";
import { prefersReducedMotion } from "../lib/dom.ts";
import { readApi, readProblem } from "../lib/read-api.ts";
import { isStatusVideoLink, statusPreviewWithoutImages } from "../lib/content/status.ts";
import { bookmarkLabel } from "../lib/bookmark.ts";
import { StatusVideoCard } from "./status-video-card";

type Problem = "busy" | "failed" | null;

/** How far the page scrolls to bring an entry's start back under the header, or null when it is already on screen. */
function backTo(card: HTMLElement): number | null {
  const entry = card.closest(".entry") ?? card;
  const header = document.querySelector(".site-header");
  const covered = header && getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
  const top = entry.getBoundingClientRect().top;
  return top < covered + 8 ? top - covered - 16 : null;
}

/**
 * The list carries the extracted text and up to nine body images, and for a longer or structured entry
 * the opening of its body as blocks. Collapsed, that opening is shown typeset (quotes, rules, emphasis)
 * and cut to about nine lines, fading out; without it the plain text is shown as before. The whole
 * body is read from the detail endpoint only when the reader asks.
 */
export function StatusBody({ entry, titleLevel = 4 }: {
  entry: StatusEntry;
  /** Heading level of the entry's title: one below the month heading it sits under. */
  titleLevel?: 3 | 4;
}) {
  const Title = `h${titleLevel}` as const;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [loaded, setLoaded] = useState<{ document: ContentDocument | null } | null>(null);
  // Without the line breaks the source leaves at the end, which would show as an empty line in the card.
  const text = trimRuns(entry.text);
  const hasBody = text.length > 0;
  // A formula in the list text is typeset as it is in the full body, not left as its source.
  const Equation = useTypesetInline(text);
  const images = entry.images ?? [];
  const videoLinks = useMemo(() => (entry.previewBody ?? []).filter(isStatusVideoLink), [entry.previewBody]);
  const videoCards = videoLinks.map(video => (
    <StatusVideoCard key={video.id} href={video.url} title={bookmarkLabel(video.url, video.title).title} cover={video.videoPreview?.cover ?? null} durationSeconds={video.videoPreview?.durationSeconds ?? null} />
  ));
  // Only an explicit false means text and images already are the whole body; an adapter that
  // does not report the field keeps the expand control.
  // The opening of the body, typeset. Kept as one object so its formulas are typeset once.
  const preview = useMemo<ContentDocument | null>(() => {
    // The current collapsed card renders images in its own strip until it adopts ordered previews.
    const blocks = statusPreviewWithoutImages((entry.previewBody ?? []).filter(block => !isStatusVideoLink(block)));
    return blocks.length ? { blocks, toc: [], completeness: "complete" } : null;
  }, [entry.previewBody]);
  const clip = useRef<HTMLDivElement>(null);
  // Opening and closing ease the card from its old size to its new one, on a press only (2026-10-28, replacing
  // M-02's roll-up): measured before the change, played once React has drawn the new content (size-motion.ts).
  // The height moves on the inner body so the card keeps its shadow and the island's tail unclipped.
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [motion] = useState(() => createSizeMotion(prefersReducedMotion));
  const returning = useRef(false);
  // While the content swaps and the card eases to its new size, the page keeps its scroll position instead of
  // the browser holding the button still (F51): released once the motion ends (scroll-anchor.ts).
  const anchor = useRef<(() => void) | null>(null);
  // The scroll back to the entry's start while it closes, if one is still moving (F52).
  const back = useRef<(() => void) | null>(null);
  const control = useRef<HTMLButtonElement>(null);
  // Closing keeps the full text while the card shrinks to its folded height, the control riding the lower edge, and
  // swaps to the folded opening only when the shrink ends (F52, the user's choice 乙 on 2026-10-30). The folded size
  // is taken as the entry opens; if the card has changed width since (a resize, a short entry that widened), the
  // remembered height no longer holds and the entry closes as before: folded content at once, then the size eases.
  const folded = useRef<{ height: number; width: number; cardWidth: number } | null>(null);
  const late = useRef<{ from: number; to: number } | null>(null);
  const [closing, setClosing] = useState(false);
  const change = (opening: boolean) => {
    if (opening && body.current && card.current) {
      const box = body.current.getBoundingClientRect();
      folded.current = { height: box.height, width: box.width, cardWidth: card.current.getBoundingClientRect().width };
    }
    back.current?.();
    back.current = null;
    anchor.current?.();
    anchor.current = holdScrollAnchor();
    motion.capture(card.current, body.current, opening);
  };
  useEffect(() => () => { back.current?.(); anchor.current?.(); }, []);
  useLayoutEffect(() => {
    const moving = motion.play(card.current, body.current);
    const release = anchor.current;
    anchor.current = null;
    // Closing a body read past its start brings the reader back to where the entry begins, on the same timeline
    // as it shrinks: set every frame from the shrinking's own progress, so both end together (F52).
    const distance = !open && returning.current && card.current ? backTo(card.current) : null;
    returning.current = false;
    let scrolling: Promise<void> | null = null;
    if (distance !== null) {
      // With reduced motion nothing shrinks (no motion is returned), so the page is set at once.
      const along = scrollAlong(moving[0] as Timed | undefined, window.scrollY, distance);
      back.current = along.stop;
      scrolling = along.finished;
    }
    // Scroll anchoring stays off until both the shrinking and the scroll back have ended.
    if (release) releaseAfter(release, scrolling ? [...moving, { finished: scrolling }] : moving);
  }, [open, loaded, motion]);
  // Closing late: the full text shrinks with the scroll back on one timeline, then the folded opening takes its place
  // in the same frame the shrink ends, at the same height and with the control where it already is.
  useLayoutEffect(() => {
    const plan = late.current;
    late.current = null;
    if (!closing || !plan || !body.current || !card.current) return;
    const moving = closeLate(body.current, control.current, plan.from, plan.to) as readonly Animation[];
    const distance = backTo(card.current);
    if (distance !== null) back.current = scrollAlong(moving[0], window.scrollY, distance).stop;
    void Promise.allSettled(moving.map(motion => motion.finished)).then(() => {
      // Scroll anchoring stays off through the swap: the [open] effect above releases it two frames later.
      flushSync(() => { setClosing(false); setOpen(false); });
      for (const motion of moving) motion.cancel();
    });
  }, [closing]);
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const box = clip.current;
    if (!box) return;
    // The fade is drawn only when the opening is taller than the nine lines it is given.
    const measure = () => setClipped(box.scrollHeight > box.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
    // Measured again whenever the opening is drawn anew, as it is after the full body is closed.
  }, [preview, open, loaded]);
  const canExpand = entry.hasMoreBody !== false || (preview !== null && (entry.previewBodyTruncated === true || clipped));

  async function toggle() {
    if (closing) return;
    if (open) {
      const box = body.current?.getBoundingClientRect(), cardWidth = card.current?.getBoundingClientRect().width;
      const was = folded.current;
      const still = prefersReducedMotion();
      if (box && was && !still && Math.abs(box.width - was.width) < 0.5 && Math.abs((cardWidth ?? 0) - was.cardWidth) < 0.5 && Math.abs(box.height - was.height) > 0.5) {
        back.current?.();
        back.current = null;
        anchor.current?.();
        anchor.current = holdScrollAnchor();
        late.current = { from: box.height, to: was.height };
        setClosing(true);
        return;
      }
      change(false);
      returning.current = true;
      setOpen(false);
      return;
    }
    if (loaded) { change(true); setOpen(true); return; }
    if (pending) return;
    setPending(true);
    setProblem(null);
    try {
      const reply = await readApi<{ document?: ContentDocument | null }>(`/api/content/status/${encodeURIComponent(entry.slug)}`);
      if (reply.data) {
        // The card stays as it is while "正在加载…" shows; it eases open only once the body is here.
        change(true);
        setLoaded({ document: reply.data.document ?? null });
        setOpen(true);
      } else {
        setProblem(readProblem(reply.code));
      }
    } catch {
      setProblem("failed");
    } finally {
      setPending(false);
    }
  }

  // An empty or unavailable body adds nothing: keep the list text and say so.
  const fullDocument = useMemo(() => {
    if (!loaded?.document || !videoLinks.length) return loaded?.document ?? null;
    const videoIds = new Set(videoLinks.map(block => block.id));
    return { ...loaded.document, blocks: loaded.document.blocks.filter(block => !videoIds.has(block.id)) };
  }, [loaded, videoLinks]);
  const full = open && fullDocument && (fullDocument.blocks.length > 0 || fullDocument.completeness === "partial") ? fullDocument : null;
  // The control sits on the card's last line, under the pictures, both folded and unfolded (F36).
  const more = canExpand ? (
    <button ref={control} type="button" className={closing ? "entry__more entry__more--riding" : "entry__more"} onClick={toggle} aria-disabled={pending} aria-expanded={open}>
      {pending ? "正在加载…" : open ? (full ? "收起" : "没有更多内容") : problem === "busy" ? "暂时加载不出来，稍后再试" : problem === "failed" ? "没有加载成功，重试" : preview && text.length ? `展开全文 · 约 ${readingLength(text)} 字` : "展开完整内容"}
    </button>
  ) : null;
  if (full) {
    return (
      <div ref={card} className="card entry__card entry__card--full">
        <div ref={body} className="entry__card-body">
          <Title className="entry__card-title">{entry.title}</Title>
          {videoCards}
          <BrowserDocumentBody document={full} topHeading={titleLevel + 1} imagePreviewWidth={800} />
          {/* Where the folded card has its pictures, so the control stays the same button and keeps focus. */}
          {null}
          {more}
        </div>
      </div>
    );
  }
  // One picture is shown up to 420 wide, so it takes the 800 preview; a grid's tiles are small enough for 400.
  const single = images.length === 1 ? images[0]! : null;
  // A tall single picture is held to 420 high from its declared size, so nothing moves when it arrives.
  const tall = single?.width && single.height ? single.height / single.width > 1.6 : false;
  return (
    // Every entry is a card as wide as what it says, its pictures inside under the words; one without a body is just its title, as wide as its picture.
    <div ref={card} className={preview ? "card entry__card entry__card--full" : hasBody ? "card entry__card" : "card entry__card entry__card--brief"}>
      <div ref={body} className="entry__card-body">
        <Title className="entry__card-title">{entry.title}</Title>
        {preview ? (
          <div ref={clip} className="entry__preview" data-clipped={clipped ? "" : undefined}>
            <BrowserDocumentBody document={preview} topHeading={titleLevel + 1} />
          </div>
        ) : hasBody ? <p><RichText runs={text} Equation={Equation} /></p> : null}
        {videoCards}
        {images.length ? (
          <LightboxProvider className={`entry__photos entry__photos--${Math.min(images.length, 3)}${tall ? " entry__photos--tall" : ""}`}>
            {images.map((image, index) => <ContentImage key={`${image.id}:${index}`} image={image} previewWidth={single ? 800 : 400} />)}
            {tall ? <span className="entry__long" aria-hidden="true">长图</span> : null}
          </LightboxProvider>
        ) : null}
        {more}
      </div>
    </div>
  );
}
