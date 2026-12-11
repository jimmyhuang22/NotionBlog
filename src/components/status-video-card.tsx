import type { ImageAsset } from "../../contracts/content.ts";
import { CoverImage } from "./cover-image";

export function StatusVideoCard({ href, title, cover, durationSeconds }: {
  href: string;
  title: string;
  cover: ImageAsset | null;
  durationSeconds: number | null;
}) {
  const duration = durationSeconds && durationSeconds > 0
    ? `${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, "0")}`
    : null;
  return (
    <a className="entry-video-card" href={href} target="_blank" rel="noopener noreferrer"
      aria-label={`${title}${duration ? `，${duration}` : ""}，在新标签页打开 B 站`}>
      {cover ? (
        <span className="entry-video-card__frame" aria-hidden="true">
          <CoverImage className="entry-video-card__cover" image={cover} previewWidth={800} label="视频封面" lazy sized={false} fallback={null} />
          {duration ? <span className="entry-video-card__duration">{duration}</span> : null}
        </span>
      ) : null}
      <span className="entry-video-card__title">{title}</span>
    </a>
  );
}
