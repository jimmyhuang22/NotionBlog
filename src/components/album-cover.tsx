"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ImageAsset } from "../../contracts/content.ts";
import { imagePreviewSrc } from "../lib/content/image-preview.ts";
import { coverColumns, coverSizes, photoRatio } from "./album-layout.ts";
import { useAlbumPicture } from "./album-photo";

/** One picture of a cover. A picture that does not arrive leaves its quiet ground; the others keep their places. */
function CoverPiece({ image, sizes, eager, urgent, onLost }: { image: ImageAsset; sizes: string; eager: boolean; urgent: boolean; onLost: () => void }) {
  const { failed, img } = useAlbumPicture(image, sizes);
  const tell = useRef(onLost);
  useEffect(() => { tell.current = onLost; });
  useEffect(() => { if (failed) tell.current(); }, [failed]);

  // Keep the usual cover visible until its sharper replacement has decoded.
  const [sharp, setSharp] = useState<HTMLImageElement | null>(null);
  const large = urgent && img.sizes && image.delivery?.mode === "display-only" &&
    Math.min(image.width ?? 0, image.delivery.maxWidth) > 800 ? imagePreviewSrc(image, 1600) : null;
  useEffect(() => {
    const node = img.ref.current;
    if (!node || !large || large === image.src) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    if (!desktop.matches) return;
    let live = true;
    node.decode().then(async () => {
      if (!live || !desktop.matches || node.naturalWidth * window.devicePixelRatio <= 800) return;
      const next = new Image();
      next.src = large;
      await next.decode();
      if (live && desktop.matches) setSharp(next);
    }).catch(() => {});
    return () => { live = false; };
  }, [large, image.src, img.ref]);
  const swapped = sharp && sharp.getAttribute("src") === large
    ? { src: sharp.src, srcSet: undefined, sizes: undefined, onError: () => setSharp(null) } : {};
  return <span className="album-cover__piece">{failed ? null : <img {...img} {...swapped} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={urgent ? "high" : undefined} />}</span>;
}

/**
 * An album's cover from the pictures there are: three (one large, two small), two side by side, one alone, or a low
 * tile saying there is none. It takes any list of pictures and never asks for more; the card beside it carries the name.
 */
export function AlbumCover({ images, photoCount, lead = false }: { images: readonly ImageAsset[]; photoCount: number | null; lead?: boolean }) {
  // Told by the pictures themselves once their retries are over; with none left the card is one without a cover.
  const [lost, setLost] = useState<ReadonlySet<string>>(() => new Set());
  const shown = images.slice(0, 3);
  if (!shown.some(image => !lost.has(image.src))) {
    return <span className="album-cover album-cover--empty" aria-hidden="true">{photoCount === 0 ? "还没有照片" : "没有封面"}</span>;
  }
  const ratios = shown.map(image => photoRatio(image.width, image.height));
  const columns = coverColumns(ratios).map(part => `minmax(0, ${part}fr)`).join(" ");
  return (
    <span className={`album-cover album-cover--${shown.length}`} style={{ "--cols": columns } as CSSProperties}>
      {shown.map((image, index) => (
        <CoverPiece
          key={`${index} ${image.src}`} image={image} sizes={coverSizes(ratios, index, lead)} eager={lead} urgent={lead && index === 0}
          onLost={() => setLost(current => new Set(current).add(image.src))}
        />
      ))}
    </span>
  );
}
