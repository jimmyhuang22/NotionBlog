"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { ImageAsset } from "../../contracts/content.ts";
import { imagePreviewSrc } from "../lib/content/image-preview.ts";
import { wallSizes, type WallPhoto } from "./album-layout.ts";
import { useLightbox } from "./lightbox";
import { useFadeIn } from "./use-fade-in";
import { useImageFailure } from "./use-image-failure";

/**
 * An album picture offered in its 400 and 800 versions, the browser choosing by `sizes`. A failure stays with the
 * version that failed: the retry asks for that one alone, so nothing larger is fetched for it. `shown` is the address
 * the browser really took, for the viewer to start from. Used by the photo wall and by the covers.
 */
export function useAlbumPicture(image: ImageAsset, sizes: string) {
  const ref = useFadeIn();
  const small = imagePreviewSrc(image, 400), medium = imagePreviewSrc(image, 800);
  // A picture smaller than 800 has a smaller "800" file; its real width is what the browser must be told.
  const widest = Math.min(800, image.width && image.width > 0 ? image.width : 800, image.delivery?.maxWidth ?? 800);
  const tiered = small !== medium && widest > 400;
  const [only, setOnly] = useState<string | null>(null);
  const { src, original, failed, retrying, lost } = useImageFailure(only ?? (tiered ? medium : small), image.src, ref);
  const taken = useRef<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const version = (img: HTMLImageElement) => img.currentSrc.endsWith(small) ? small : img.currentSrc.endsWith(medium) ? medium : null;
  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    taken.current = version(img);
    if (img.complete && img.naturalWidth > 0) setShown(taken.current);
    // Only what is there when the page becomes interactive; later arrivals report through onLoad.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A failure before the page was interactive is found by the hook itself, without passing onError below.
  useEffect(() => { if (retrying) setOnly(current => current ?? taken.current ?? medium); }, [retrying, medium]);
  return {
    failed, original, shown, medium,
    img: {
      ref, src, ...(tiered && !only && !retrying && !original ? { srcSet: `${small} 400w, ${medium} ${widest}w`, sizes } : {}),
      width: image.width || undefined, height: image.height || undefined, decoding: "async" as const,
      onLoad: (event: { currentTarget: HTMLImageElement }) => { if (!retrying) setShown(version(event.currentTarget)); },
      onError: (event: { currentTarget: HTMLImageElement }) => {
        const at = version(event.currentTarget);
        if (at && !retrying) { taken.current = at; if (tiered) setOnly(at); }
        lost();
      },
    },
  };
}

/** A picture that did not arrive, drawn small enough for the narrowest tile. */
export function LostPicture() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5h16v13H4zM4 15l4.5-4 3.5 3 2.5-2 5.5 4M3 21 21 3" /></svg>;
}

function PhotoTile({ photo }: { photo: WallPhoto }) {
  const { image, caption, position, ratio, places } = photo;
  const lightbox = useLightbox();
  const key = useId();
  const { failed, original, shown, medium, img } = useAlbumPicture(image, wallSizes(places));
  const { src, alt, width, height } = image;
  const words = caption || alt;
  const name = words ? `${position}：${words}` : position;
  // Self-hosted display-only: src is already the largest version there is (see content-image.tsx).
  const maxWidth = image.delivery?.mode === "display-only" ? image.delivery.maxWidth : undefined;
  // Where the page fell back to the original there is no smaller version to start from.
  const near = medium === src || original ? undefined : medium;
  const preview = near && (shown ?? near);
  const larger = preview && maxWidth === undefined ? imagePreviewSrc(image, 1600) : src;
  const large = larger === src || larger === preview ? undefined : larger;
  // A photo that failed here stays in the viewer's sequence, where it can be asked for again.
  useEffect(() => lightbox?.register({ key, src, alt, caption, name, preview, near, large, width, height, ...(maxWidth === undefined ? {} : { maxWidth }) }),
    [lightbox, key, src, alt, caption, name, preview, near, large, width, height, maxWidth]);
  const vars: Record<string, number> = { "--ratio": Math.round(ratio * 1e4) / 1e4 };
  for (const [band, place] of Object.entries(places)) Object.assign(vars, { [`--${band}-share`]: place.share, [`--${band}-gaps`]: place.gaps, [`--${band}-rest`]: place.rest });
  const tile = (
    <button
      type="button" className="photo-tile" data-photo={key} style={caption ? undefined : vars as CSSProperties}
      aria-label={`${failed ? `${position}：图片暂时无法显示` : name}，查看大图`} onClick={() => lightbox?.open(key)}
    >
      {/* The button's name says what the picture shows. */}
      {failed ? <span className="photo-tile__lost" aria-hidden="true"><LostPicture /><span>图片暂时无法显示</span></span> : <img {...img} alt="" loading="lazy" />}
    </button>
  );
  if (!caption) return tile;
  // The button's name already says the caption, except where the photo failed: it is read once either way.
  return (
    <div className="photo-piece" style={vars as CSSProperties}>
      {tile}
      <div className="photo-piece__words" aria-hidden={failed ? undefined : true}>{caption}</div>
    </div>
  );
}

/** Neighbouring photos as rows of equal height, in order and uncropped (album-layout.ts, album.css). */
export function PhotoWall({ photos }: { photos: WallPhoto[] }) {
  return (
    <div className={`photo-wall${photos[0]?.few ? " photo-wall--few" : ""}`}>
      <div className="photo-wall__rows">{photos.map(photo => <PhotoTile key={`${photo.id} ${photo.image.src}`} photo={photo} />)}</div>
    </div>
  );
}
