const STAR_PATH = "M12 2.4l2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17l-5.72 3.01 1.09-6.37-4.63-4.51 6.4-.93z";

/** Crisp warm-gold vector stars for a movie's personal 5-star rating (list cards & detail hero). */
export function MovieStars({ count, size = "sm" }: { count: number; size?: "sm" | "lg" }) {
  return (
    <span className={size === "lg" ? "movie-stars movie-stars--lg" : "movie-stars"} aria-label={`${count} / 5 星`}>
      {Array.from({ length: 5 }, (_, index) => (
        <svg key={index} className={index < count ? "movie-star is-on" : "movie-star"} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d={STAR_PATH} />
        </svg>
      ))}
    </span>
  );
}
