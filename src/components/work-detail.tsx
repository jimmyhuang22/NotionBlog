import Link from "next/link";
import type { ReactNode } from "react";
import type { Book, ContentDocument, DateRange, Game, GamePlayVideo, Movie, Rating } from "../../contracts/content.ts";
import { gameDetailArtwork, imagePreviewSrc } from "../lib/content/image-preview.ts";
import { rangeLabel, ratingLabel } from "../lib/format.ts";
import { cardTimeLabel, libraryHref, movieRatingFact, movieStarCount, platformChips, ratingDots, statusLabel, type LibraryItem } from "../lib/library.ts";
import { dateStripNotes, gameDateRows, platformDay, stripDate } from "../lib/game-dates.ts";
import { filmDetailMeta, filmTimelineData } from "../lib/movie-dates.ts";
import { bookJourneyData, bookReviewDocument, type BookJourneyData } from "../lib/book-dates.ts";
import { bookRecord, gameNotes, movieRecord } from "../lib/work-record.ts";
import { Cover } from "./library-grid";
import { MovieStars } from "./movie-stars";
import { FilmTimeline } from "./film-timeline";
import { BookPanel } from "./book-panel";
import { RichDocumentBody } from "./rich-document";
import { PlatformChips } from "./platform-chips";
import { GamePanel } from "./game-panel";
import { GameIntro } from "./game-intro";
import { WorksCard } from "./works-card";
import { PlatformMark } from "./platform-signs";
import { PlatinumCup, TrophyPlatform } from "./trophy-marks";
import { earnedWithin, gradeLabel, gradeOrder, setPercent, setPlatinum, trophyAnchors, type TrophySet } from "../lib/game-trophies.ts";

/** What the owner calls the write-up for each kind, in the line that says there is none. */
const recordWords: Record<LibraryItem["kind"], string> = { movie: "观后感", book: "读后感", game: "游玩记录" };

/** The owner's rating: ink dots when they can be drawn, the source's value beside them always. */
export function RatingValue({ rating }: { rating: Rating | null }) {
  const dots = ratingDots(rating);
  return (
    <dd className="work__rating">
      {dots ? <span className="work__dots" aria-hidden="true">{Array.from({ length: dots.total }, (_, index) => <i key={index} className={index < dots.filled ? "is-on" : undefined} />)}</span> : null}
      {ratingLabel(rating, "未评分")}
    </dd>
  );
}

/** The record below the facts, or one quiet line when there is none; shared by every kind. */
export function WorkRecord({ item, document, quiet = false, bare = false }: { item: LibraryItem; document: ContentDocument | null; quiet?: boolean; bare?: boolean }) {
  // Many works are a record without a write-up: no body means no empty reading card. A game's sits in a card of its own (`bare`).
  if (document && (document.blocks.length > 0 || document.completeness === "partial")) return <article className={bare ? "reading__article" : "reading__article card"} aria-label="我的记录"><RichDocumentBody document={document} imagePreviewWidth={800} /></article>;
  // Where a write-up would be, a quiet slip says there is none yet (W-05, 2026-10-20); a wish has nothing to write.
  // A body that was not loaded (null, unlike an empty one) is not "none yet": the slip says it did not load.
  if (item.status === "wishlist") return null;
  if (document === null) return <p className="work__record-empty">{recordWords[item.kind]}暂时没有加载，稍后刷新再试。</p>;
  // A game whose trophy section shows already has something under its facts: "none yet" shows only when both are
  // missing (2026-11-20). The side summary alone does not count: the column beside it would be left empty.
  if (quiet) return null;
  return <p className="work__record-empty">还没有写下{recordWords[item.kind]}。</p>;
}

/**
 * A film or series (方案 3 · 宽幕首屏 + 通栏时间线 + 专注单栏影评, 2026-12-09):
 * wide blurred cinema backdrop housing poster + 4-layer zero-duplication metadata (top-aligned baseline),
 * overlapping cleanly into a full-width adaptive timeline card (folding 5+ rewatches into an expandable grid),
 * followed by a centered single-column editorial reading flow for episode notes and personal review.
 */
export function FilmPage({ type, label, item, document, timeZone, neighbours }: { type: string; label: string; item: Movie; document: ContentDocument | null; timeZone: string; neighbours: ReactNode }) {
  const record = movieRecord(document, item.watchedDate);
  const timeline = filmTimelineData(item, record.viewings, timeZone);
  const meta = filmDetailMeta(item, timeline?.viewingCount ?? 0);
  const stars = movieStarCount(item.rating);
  const personalScore = stars !== null
    ? (item.rating?.value !== null && item.rating?.value !== undefined && Number.isFinite(item.rating.value) ? item.rating.value.toFixed(1) : `${stars}.0`)
    : null;
  const publicRating = movieRatingFact(item);
  const actors = item.actors.length ? item.actors.join("、") : null;
  const band = item.cover ? { "--band": `url("${imagePreviewSrc(item.cover, 400)}")` } as React.CSSProperties : undefined;
  return (
    <>
      <div className={`film-band${item.cover ? "" : " film-band--plain"}`} style={band}>
        <div className="wrap film-band__in">
          <nav className="game-band__nav" aria-label="返回">
            <Link className="game-band__back" href={libraryHref(type, null, null)}>
              <svg className="game-band__back-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M12.5 8H4M7.5 4.5L4 8l3.5 3.5" /></svg>
              <span>返回{label}</span>
            </Link>
          </nav>
          <div className="film-hero">
            <div className="film-hero__poster work__cover">
              <Cover image={item.cover} title={item.title} previewWidth={800} priority="high" />
            </div>
            <div className="film-hero__info">
              <div className="film-hero__eyebrow">
                <span className="film-hero__kind">{meta.kindLabel}</span>
                {meta.genres.length ? <><span className="film-hero__dot" aria-hidden="true">·</span><span className="film-hero__genres">{meta.genres.join(" / ")}</span></> : null}
                {meta.isTop250 ? <span className="film-hero__top250">豆瓣 TOP 250</span> : null}
              </div>
              <div className="film-hero__titles">
                <h1 className="film-hero__title">{item.title}</h1>
                {item.originalTitle && item.originalTitle !== item.title ? <p className="film-hero__orig">{item.originalTitle}</p> : null}
              </div>
              {item.director || actors ? (
                <div className="film-hero__credits">
                  {item.director ? <span className="film-hero__credit"><small>导演</small><b>{item.director}</b></span> : null}
                  {item.director && actors ? <span className="film-hero__dot" aria-hidden="true">·</span> : null}
                  {actors ? <span className="film-hero__credit"><small>主演</small><b>{actors}</b></span> : null}
                </div>
              ) : null}
              <div className="film-hero__scores">
                <span className={`film-hero__state${item.status === "wishlist" ? " film-hero__state--wish" : ""}`}><i aria-hidden="true" />{meta.statusText}</span>
                {stars !== null ? (
                  <span className="film-hero__mine">
                    <MovieStars count={stars} size="lg" />
                    <b>{personalScore}</b>
                  </span>
                ) : item.rating ? (
                  <span className="film-hero__mine"><b>{ratingLabel(item.rating)}</b></span>
                ) : null}
                {publicRating ? (
                  <span className="film-hero__pub">
                    <small>{publicRating[0]}</small>
                    <b>{publicRating[1]}</b>
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className={`film-page${timeline ? "" : " film-page--no-timeline"}`}>
          {timeline ? <FilmTimeline data={timeline} /> : null}
          <div className="film-page__body">
            {record.episodes.length ? (
              <section className="film-episodes" aria-label="分集摘录">
                <div className="film-episodes__head">
                  <h2 className="film-episodes__title">分集摘录</h2>
                  <small>{record.episodes.length} 集</small>
                </div>
                <ol className="film-episodes__list">
                  {record.episodes.map(episode => (
                    <li key={episode.number}>
                      <div className="film-episodes__num">
                        <b>EP {String(episode.number).padStart(2, "0")}</b>
                        {episode.name ? <small>{episode.name}</small> : null}
                      </div>
                      <p>{episode.text}</p>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            <WorkRecord item={item} document={record.document} quiet={record.episodes.length > 0} bare />
            {neighbours}
          </div>
        </div>
      </div>
    </>
  );
}


const outside = (url: string) => { try { return new URL(url).hostname.endsWith("douban.com") ? "豆瓣条目" : "外部条目"; } catch { return "外部条目"; } };

function BookJourney({ data }: { data: BookJourneyData }) {
  if (data.mode === "reading") {
    return (
      <section className="card game-card book-journey book-journey--reading" aria-label="阅读进度">
        <div className="book-journey__end">
          <small>开始读</small>
          <strong className="book-journey__val">{data.startLabel}</strong>
        </div>
        <div className="book-journey__track" style={{ "--progress": data.progressWidth } as React.CSSProperties}>
          {data.percent !== null ? <span className="book-journey__pct">已读 {data.percent}%</span> : null}
        </div>
        <div className="book-journey__end book-journey__end--right">
          <small>读到</small>
          <strong className="book-journey__val">{data.endLabel}</strong>
        </div>
      </section>
    );
  }
  return (
    <section className="card game-card game-card--dates film-dates" aria-label="阅读历程">
      {data.oneYear ? <p className="game-dates__one-year" aria-hidden="true">{data.oneYear} 年</p> : null}
      <ol
        className={`game-dates${data.oneYear ? " game-dates--one-year" : ""}`}
        aria-label={data.oneYear ? `${data.oneYear} 年的阅读日期` : "阅读日期"}
        style={{ "--steps": data.steps.length } as React.CSSProperties}
      >
        {data.steps.map(step => (
          <li key={step.key} className="game-dates__own">
            <b>{step.label}</b>
            <span className="game-dates__when">
              {data.oneYear ? null : <strong className="game-dates__year">{step.date.year}<span className="visually-hidden"> 年</span></strong>}
              <span className="game-dates__days">
                {step.date.days.map((piece, index) => <span key={index}>{index ? " " : null}<span className="game-dates__piece">{piece}</span></span>)}
              </span>
            </span>
            {step.gap ? <em>{step.gap}</em> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * A book (方案 1 · 纸面书房头图 + 通栏阅读历程 + 读后感/摘录 Tab, 2026-12-10):
 * serene paper-tinted studio header housing the tactile spine-grooved cover and 4-layer zero-duplication facts,
 * overlapping cleanly into a full-width reading journey / progress card, followed by a centered 780px editorial
 * column switching cleanly between the owner's review and literary excerpt slips.
 */
export function BookPage({ type, label, item, document, timeZone, neighbours }: { type: string; label: string; item: Book; document: ContentDocument | null; timeZone: string; neighbours: ReactNode }) {
  const record = bookRecord(document);
  const journey = bookJourneyData(item, timeZone);
  const authors = item.authors.length ? item.authors.join("、") : null;
  const stars = movieStarCount(item.personalRating);
  const personalScore = stars !== null
    ? (item.personalRating?.value !== null && item.personalRating?.value !== undefined && Number.isFinite(item.personalRating.value) ? item.personalRating.value.toFixed(1) : `${stars}.0`)
    : null;
  const hasRest = Boolean(record.rest && (record.rest.blocks.length > 0 || record.rest.completeness === "partial"));
  const hasExcerpts = Boolean(record.excerpts && record.excerpts.blocks.length > 0);
  const reviewDoc = bookReviewDocument(record.rest, hasRest && hasExcerpts);
  const reviewNode = hasRest ? <WorkRecord item={item} document={reviewDoc} bare /> : null;
  const excerptsNode = hasExcerpts ? <RichDocumentBody document={record.excerpts!} imagePreviewWidth={800} topHeading={3} /> : null;
  const emptyNode = <WorkRecord item={item} document={record.rest} bare />;

  return (
    <>
      <div className="book-band">
        <div className="wrap book-band__in">
          <nav className="game-band__nav" aria-label="返回">
            <Link className="game-band__back book-band__back" href={libraryHref(type, null, null)}>
              <svg className="game-band__back-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M12.5 8H4M7.5 4.5L4 8l3.5 3.5" /></svg>
              <span>返回{label}</span>
            </Link>
          </nav>
          <div className="book-hero">
            <div className="book-poster work__cover">
              <Cover image={item.cover} title={item.title} previewWidth={800} priority="high" />
            </div>
            <div className="book-hero__info">
              <div className="book-hero__eyebrow">
                <span className="book-hero__kind">书籍</span>
                {item.tags.length ? <><span className="book-hero__dot" aria-hidden="true">·</span><span>{item.tags.join(" / ")}</span></> : null}
              </div>
              <h1 className="book-hero__title">{item.title}</h1>
              {authors ? <p className="book-hero__author">{authors} 著</p> : null}
              <div className="book-hero__scores">
                <span className={`book-hero__state book-hero__state--${item.status}`}><i aria-hidden="true" />{statusLabel(item)}</span>
                {stars !== null ? (
                  <span className="book-hero__mine">
                    <MovieStars count={stars} size="lg" />
                    <b>{personalScore}</b>
                  </span>
                ) : item.personalRating ? (
                  <span className="book-hero__mine"><b>{ratingLabel(item.personalRating)}</b></span>
                ) : null}
                {item.doubanRating !== null ? (
                  <span className="book-hero__pub">
                    <small>豆瓣评分</small>
                    <b>{item.doubanRating.toFixed(1)}</b>
                  </span>
                ) : null}
                {item.totalPages !== null && item.status !== "reading" ? <span className="book-hero__meta">{item.totalPages} 页</span> : null}
                {item.externalUrl ? <a className="book-hero__ext" href={item.externalUrl} target="_blank" rel="noopener noreferrer">{outside(item.externalUrl)} ↗</a> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className={`book-detail-page${journey ? "" : " book-detail-page--plain"}`}>
          {journey ? <BookJourney data={journey} /> : null}
          <div className="book-page__body">
            <BookPanel review={reviewNode} excerpts={excerptsNode} excerptCount={record.excerptCount} empty={emptyNode} />
            {neighbours}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * The game's days in the order they happened: its release, then what the platforms report and the date the owner
 * wrote (the rows and their rules are gameDateRows', the owner's of 2026-10-16). The owner's own date has a filled
 * dot. A row without a date keeps its place at the end and says so.
 */
function timelineRows(item: Game, timeZone: string) {
  const rows: { label: string; range: DateRange | null; own: boolean }[] = gameDateRows(item, timeZone).map(([label, range]) => ({ label, range, own: label === "体验日期" || label === "游玩日期" }));
  if (item.releaseDate) rows.push({ label: "发售", range: item.releaseDate, own: false });
  // On the same day the release comes first: a game is played on its release day, not before it.
  const known = rows.filter(row => row.range && rangeLabel(row.range, timeZone)).sort((a, b) => a.range!.start.slice(0, 10).localeCompare(b.range!.start.slice(0, 10)) || Number(b.label === "发售") - Number(a.label === "发售"));
  // A game only wished for has not been played: no "日期未记录" row for its play (2026-11-19, narrowing 10-16's rule).
  const unknown = item.status === "wishlist" ? [] : rows.filter(row => !row.range || !rangeLabel(row.range, timeZone));
  return [...known, ...unknown];
}

/**
 * The days in a card of their own at the top of the main column (2026-11-21; in a card since 2026-11-24). Between two
 * dates, how long it was; under a range, how many days it ran. Each date stands centred under its dot on one line from
 * the first to the last (丙, 2026-11-24: the card has no title of its own, the line is its head), and leads with its
 * year in large type and the day under it (乙 of 2026-11-22), so the strip reads year to year; a year the date before
 * already showed is quieter. When every date falls in one year the year is written once above the line and the days
 * take the large type (甲, 2026-11-23). The owner's own dates can carry how many trophies came within them
 * (`ownNote`), said here rather than again in the trophy tab. A narrow card stands the strip upright.
 */
function GameDates({ item, timeZone, ownNote = null }: { item: Game; timeZone: string; ownNote?: string | null }) {
  const rows = timelineRows(item, timeZone);
  if (!rows.length) return null;
  const notes = dateStripNotes(rows.map(row => row.range), timeZone);
  const dates = rows.map(row => row.range ? stripDate(row.range, timeZone) : null);
  const known = dates.filter(date => date !== null);
  const oneYear = known.length > 1 && known.every(date => date.first === known[0]!.first && date.last === known[0]!.first) ? known[0]!.first : null;
  let shownYear: number | null = null;
  return (
    <section className="card game-card game-card--dates" aria-label="时间线">
      {oneYear ? <p className="game-dates__one-year" aria-hidden="true">{oneYear} 年</p> : null}
      <ol className={`game-dates${oneYear ? " game-dates--one-year" : ""}`} aria-label={oneYear ? `${oneYear} 年的日期` : "日期"} style={{ "--steps": rows.length } as React.CSSProperties}>
        {rows.map((row, index) => {
          const date = dates[index];
          const again = !!date && date.first === shownYear;
          if (date) shownYear = date.last;
          const small = [notes[index]!.length, row.own ? ownNote : null].filter(Boolean).join(" · ");
          return (
            <li key={row.label} className={row.own ? "game-dates__own" : undefined}>
              <b>{row.label}</b>
              {date ? (
                <span className="game-dates__when">
                  {oneYear ? null : <strong className={`game-dates__year${again ? " game-dates__year--again" : ""}${date.first !== date.last ? " game-dates__year--span" : ""}`}>{date.year.replace(" – ", " – ")}<span className="visually-hidden"> 年</span></strong>}
                  <span className="game-dates__days">{date.days.map((piece, at) => <span key={at}>{at ? " " : null}<span className="game-dates__piece">{piece}</span></span>)}</span>
                </span>
              ) : <span className="game-dates__none">日期未记录</span>}
              {small ? <small>{small}</small> : null}
              {notes[index]!.gap ? <em>{notes[index]!.gap}</em> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * The trophies in the record card (2026-11-20; in the card since 2026-11-24). Several platforms keep a row each, never
 * added together (甲, 2026-11-22): the outline and name, the bars starting on one line and the counts at one edge; a set
 * with its platinum has a platinum bar and says "白金", one with nothing earned is quiet. One set has a ring with its
 * share instead (a ring says one platform; with several it could only speak for one), its platform and the count
 * beside it, and the grades under it when the platform has grades. A set whose list the page has links to it in the
 * trophy tab ("#trophies-ps5"). No sets, nothing: a Nintendo game has none.
 */
function TrophySummary({ sets, anchors }: { sets: TrophySet[]; anchors: string[] }) {
  if (!sets.length) return null;
  const listed = (set: TrophySet) => !!set.trophies?.length;
  if (sets.length > 1) {
    return (
      <div className="game-record__trophies">
        <h3 className="game-record__sub">奖杯</h3>
        <ul className="game-trophy-sum__sets">
          {sets.map((set, index) => {
            const platinum = setPlatinum(set);
            const row = (
              <>
                <TrophyPlatform platform={set.platform} /><i style={{ "--share": `${setPercent(set)}%` } as React.CSSProperties} aria-hidden="true" />
                <span className="game-trophy-sum__n">
                  {platinum ? <PlatinumCup className="game-trophy-sum__cup" /> : null}
                  {platinum && set.earned === set.total ? <>白金<span className="visually-hidden">，{set.earned} / {set.total}</span></> : <><b>{set.earned}</b> / {set.total}</>}
                </span>
              </>
            );
            return (
              <li key={set.id} className={platinum ? "game-trophy-sum__set--platinum" : set.earned === 0 ? "game-trophy-sum__set--none" : undefined}>
                {listed(set) ? <a className="game-trophy-sum__row" href={`#${anchors[index]}`}>{row}</a> : <span className="game-trophy-sum__row">{row}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }
  const [set] = sets as [TrophySet];
  const platinum = setPlatinum(set);
  const share = setPercent(set);
  const ring = (
    <span className={`game-trophy-ring${platinum ? " game-trophy-ring--platinum" : ""}`} style={{ "--share": `${share}%` } as React.CSSProperties}>
      <span>{platinum ? <><PlatinumCup className="game-trophy-ring__cup" />白金</> : <>{share}%</>}<span className="visually-hidden">，完成 {share}%</span></span>
    </span>
  );
  const singleBody = (
    <>
      <span className="game-trophy-one__ring">{ring}</span>
      <div>
        <p className="game-trophy-one__platform"><TrophyPlatform platform={set.platform} /></p>
        <p className="game-trophy-one__count"><b>{set.earned}</b> / {set.total} 个</p>
      </div>
    </>
  );
  return (
    <div className="game-record__trophies">
      <h3 className="game-record__sub">奖杯</h3>
      {listed(set)
        ? <a href="#trophies" className="game-trophy-one game-trophy-one--link" aria-label={`看${set.platform}的奖杯`}>{singleBody}</a>
        : <div className="game-trophy-one">{singleBody}</div>}
      {set.grades ? <p className="game-trophy-sum__grades">{gradeOrder.map(grade => <span key={grade} className={`game-trophy__grade game-trophy__grade--${grade}`}><span>{gradeLabel[grade]} {set.grades![grade].earned}<small>/{set.grades![grade].total}</small></span></span>)}</p> : null}
    </div>
  );
}

/**
 * The owner's recording of the game, at the foot of the record column (2026-11-24): its cover is usually the game's own
 * art, so it sits low rather than echo the art at the top. A recording that is one of the owner's published works is
 * drawn as on the works page; any other address the owner gave is a plain way out to Bilibili.
 */
function GameVideo({ video, timeZone }: { video: GamePlayVideo | null; timeZone: string }) {
  if (!video) return null;
  const shown = video.url.replace(/^https?:\/\/(www\.)?/u, "").replace(/\/$/u, "");
  return (
    <section className="card game-card game-video" aria-labelledby="game-video-title">
      <h2 id="game-video-title" className="game-card__title">游玩录像</h2>
      {video.work ? <WorksCard work={video.work} timeZone={timeZone} withYear /> : (
        <a className="game-video__link" href={video.url} target="_blank" rel="noopener noreferrer">
          <PlatformMark platform="bilibili" size={22} square />
          <span><b>B 站视频</b><small>{shown}</small></span>
        </a>
      )}
    </section>
  );
}

/**
 * A game (the owner's pick 乙 of 2026-11-19, "全幅主视觉", after the PlayStation Store and Apple TV): every game's
 * cover is wide key art, so it runs the width of the page unblurred and fades into the paper; the title and the
 * platforms stand on it, and the game's story in two lines when the owner wrote one. Below it, cards (甲,
 * 2026-11-24): on the left, the owner's record (the status, the rating, the time played and the trophies), what the
 * game is (who made and published it, its kinds) and the owner's recording, staying in view; on the right, the days,
 * then the write-up and the trophies in one card behind a switch. On a phone one column: the record, the days, the
 * write-up and trophies, what the game is, the recording. There is no estimate of how long a game takes: the owner
 * does not keep one (2026-11-23).
 */
export function GamePage({ type, label, item, document, timeZone, neighbours, trophySets = [] }: { type: string; label: string; item: Game; document: ContentDocument | null; timeZone: string; neighbours: ReactNode; trophySets?: TrophySet[] }) {
  const notes = gameNotes(document, { video: !!item.playVideo });
  const about = item.about ?? null;
  const developers = about?.developers ?? [], publishers = about?.publishers ?? [];
  // With one full set whose dated trophies all came within the owner's own dates, the strip says how many under those
  // dates and the trophy tab does not repeat the days (甲, 2026-11-23).
  const full = trophySets.filter(set => set.trophies?.length);
  const own = item.playedDate ? platformDay(item.playedDate, timeZone) : null;
  const within = full.length === 1 && own ? earnedWithin(full[0]!.trophies!, own.start, own.end ?? own.start) : null;
  const anchors = trophyAnchors(trophySets);
  const played = cardTimeLabel(item.playedTime);
  const artwork = item.cover ? gameDetailArtwork(item.cover) : null;
  const art = artwork ? {
    "--art": `url("${artwork.standard}")`,
    ...(artwork.desktop ? { "--art-desktop": `url("${artwork.desktop}")` } : {}),
  } as React.CSSProperties : undefined;
  const chips = platformChips(item.platforms);
  return (
    <>
      <div className={`game-band${item.cover ? "" : " game-band--plain"}`} style={art}>
        <div className="wrap game-band__in">
          <nav className="game-band__nav" aria-label="返回">
            <Link className="game-band__back" href={libraryHref(type, null, null)}>
              <svg className="game-band__back-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M12.5 8H4M7.5 4.5L4 8l3.5 3.5" /></svg>
              <span>返回{label}</span>
            </Link>
          </nav>
          <div className="game-band__text">
            <h1 className="game-band__title">{item.title}</h1>
            {chips.length ? <p className="game-band__platforms"><span className="visually-hidden">平台：</span><PlatformChips chips={chips} /></p> : null}
            {about?.summary ? <GameIntro text={about.summary} /> : null}
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="work-game">
          <GameDates item={item} timeZone={timeZone} ownNote={within ? `拿到 ${within} 个奖杯` : null} />
          <div className="work-game__side">
            <section className="card game-card game-record" aria-labelledby="game-record-title">
              <h2 id="game-record-title" className="game-card__title">我的游玩</h2>
              <dl className="game-record__facts">
                <div className="game-record__state">
                  <dt className="visually-hidden">状态</dt><dd><span className={`work-game__state work-game__state--${item.status}`}>{statusLabel(item)}</span></dd>
                  {item.rating ? <><dt className="visually-hidden">我的评分</dt><RatingValue rating={item.rating} /></> : null}
                </div>
                {/* A game not yet played has no time to tell. */}
                {item.status === "wishlist" && !played ? null : (
                  <div className="game-record__time">
                    <dt className="visually-hidden">已玩时长</dt>
                    <dd>{played ? <><b>{played}</b><small>已玩</small></> : <span className="game-record__none">时长未记录</span>}</dd>
                  </div>
                )}
              </dl>
              <TrophySummary sets={trophySets} anchors={anchors} />
              {/* What the game is: merged beneath a hairline divider inside the record card (方案3, 2026-12-07). */}
              {developers.length || publishers.length || item.tags.length ? (
                <div className="game-record__about">
                  <h3 className="game-record__sub">关于</h3>
                  <dl className="game-about__facts">
                    {developers.length ? <><dt>开发</dt><dd>{developers.join("、")}</dd></> : null}
                    {publishers.length ? <><dt>发行</dt><dd>{publishers.join("、")}</dd></> : null}
                    {item.tags.length ? <><dt>类型</dt><dd className="reading__tags">{item.tags.map(tag => <span key={tag} className="tag">{tag}</span>)}</dd></> : null}
                  </dl>
                </div>
              ) : null}
            </section>
            <GameVideo video={item.playVideo ?? null} timeZone={timeZone} />
          </div>
          <div className="work-game__main">
            <GamePanel notes={WorkRecord({ item, document: notes, quiet: full.length > 0, bare: true })} sets={trophySets} anchors={anchors} spanInStrip={within !== null} />
            {neighbours}
          </div>
        </div>
      </div>
    </>
  );
}
