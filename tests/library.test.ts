import test from "node:test";
import assert from "node:assert/strict";
import { fixtureItems } from "../fixtures/content.ts";
import { cardParts, itemDate, knownStatusLabel, libraryHref, libraryOrders, librarySections, statusLabel, workSentence, workFactText } from "../src/lib/library.ts";
import { validateListQuery } from "../src/lib/content/query.ts";

test("every library tab is a status filter the list endpoint accepts", () => {
  for (const section of Object.values(librarySections)) {
    for (const [status] of section.tabs) assert.doesNotThrow(() => validateListQuery(section.kind, { status }), `${section.kind}:${status}`);
  }
});

test("library labels state missing values instead of inventing them", () => {
  for (const item of [...fixtureItems.movie, ...fixtureItems.book, ...fixtureItems.game]) assert.ok(statusLabel(item).length > 0);
  // Games are drawn as their cases (gameCaseFace); films and books say only known facts, each a whole piece.
  for (const item of [...fixtureItems.movie, ...fixtureItems.book]) {
    for (const part of cardParts(item)) assert.ok(part.trim() && !/null|undefined|NaN/u.test(part), part);
  }
  const wishlist = fixtureItems.movie.find(movie => movie.status === "wishlist")!;
  assert.equal(statusLabel(wishlist), "想看");
  assert.equal(itemDate(wishlist), wishlist.watchedDate);
  assert.equal(statusLabel({ ...fixtureItems.book[0]!, status: "wishlist" }), "想读");
  assert.equal(statusLabel({ ...fixtureItems.game[0]!, status: "wishlist" }), "想玩");
  // A card says only a known status; the detail page still says an unknown one.
  assert.equal(knownStatusLabel({ ...fixtureItems.game[0]!, status: "unknown" }), null);
  assert.equal(statusLabel({ ...fixtureItems.game[0]!, status: "unknown" }), "状态未记录");
  assert.equal(knownStatusLabel({ ...fixtureItems.game[0]!, status: "platinumed" }), "白金");
  assert.equal(knownStatusLabel({ ...fixtureItems.game[0]!, status: "wishlist" }), "想玩");
});

test("album meta omits an unknown photo count and states a known empty album", async () => {
  const { albumMeta } = await import("../src/lib/album.ts");
  const album = fixtureItems.album[0]!;
  assert.equal(albumMeta({ ...album, photoCount: null }, "UTC"), "2026 年 10 月 9 日");
  assert.equal(albumMeta({ ...album, photoCount: 2 }, "UTC"), "2026 年 10 月 9 日 · 2 张");
  assert.equal(albumMeta({ ...album, date: null, photoCount: 0 }, "UTC"), "日期未记录 · 暂无照片");
});

test("every library order is accepted by the list endpoint and addresses keep both choices", () => {
  for (const section of Object.values(librarySections)) {
    for (const [order] of libraryOrders) if (order) assert.doesNotThrow(() => validateListQuery(section.kind, { order }), `${section.kind}:${order}`);
  }
  assert.equal(libraryHref("games", null, null), "/library/games");
  assert.equal(libraryHref("games", "playing", null), "/library/games?status=playing");
  assert.equal(libraryHref("books", null, "date-asc"), "/library/books?order=date-asc");
  assert.equal(libraryHref("books", "given-up", "date-asc"), "/library/books?status=given-up&order=date-asc");
  assert.equal(libraryHref("movies", null, null, 2025), "/library/movies?year=2025");
  // A section's default status is its plain address, so each status has one address.
  assert.equal(libraryHref("movies", "watched", "date-asc", "undated"), "/library/movies?year=undated&order=date-asc");
  assert.equal(libraryHref("movies", "wishlist", null), "/library/movies?status=wishlist");
  assert.equal(libraryHref("books", "read", null), "/library/books");
  assert.equal(libraryHref("games", "completed", null), "/library/games");
  for (const section of Object.values(librarySections)) assert.ok(section.tabs.some(([value]) => value === section.defaultStatus), section.kind);
});

test("a film card says only its rating, and its kind sits on the cover unless it is a film", async () => {
  // A film card says only its rating, and its kind sits on the cover unless it is a film
  const { cardParts, coverBadge, movieStarCount, movieWishlistMeta } = await import("../src/lib/library.ts");
  const movie = fixtureItems.movie[0]!;
  assert.deepEqual(cardParts({ ...movie, rating: null }), ["未评分"]);
  assert.equal(cardParts({ ...movie, rating: { value: null, scale: null, label: "⭐️⭐️⭐️⭐️" } })[0], "★★★★");
  assert.equal(movieStarCount({ value: 4, scale: null, label: "⭐️⭐️⭐️⭐️" }), 4);
  assert.equal(movieStarCount({ value: null, scale: null, label: "★★★★★" }), 5);
  assert.equal(movieStarCount({ value: 8, scale: 10, label: "8/10" }), null);
  assert.equal(movieStarCount(null), null);
  assert.deepEqual(movieWishlistMeta({ publicRating: 8.9, doubanRating: 8.9, ratingSource: null, tags: ["豆瓣TOP250", "科幻", "冒险", "惊悚"] }), {
    publicScore: "8.9",
    tags: ["科幻", "冒险"],
    isTop250: true,
  });
  assert.deepEqual(movieWishlistMeta({ publicRating: null, doubanRating: null, ratingSource: null, tags: ["剧情"] }), {
    publicScore: null,
    tags: ["剧情"],
    isTop250: false,
  });
  assert.equal(coverBadge({ ...movie, mediaType: "电影" }), null);
  assert.equal(coverBadge({ ...movie, mediaType: null }), null);
  assert.equal(coverBadge({ ...movie, mediaType: "剧集" }), "剧集");
  // Books and games keep their summary line, and never a badge.
  assert.equal(coverBadge(fixtureItems.book[0]!), null);
});

test("ratings on a small whole scale draw as dots, anything else stays text", async () => {
  const { ratingDots, progressWidth } = await import("../src/lib/library.ts");
  assert.deepEqual(ratingDots({ value: 4, scale: 5, label: "" }), { filled: 4, total: 5 });
  // The exact value is printed beside the dots, so half marks round to whole dots.
  assert.deepEqual(ratingDots({ value: 3.5, scale: 5, label: "" }), { filled: 4, total: 5 });
  assert.deepEqual(ratingDots({ value: 0, scale: 10, label: "" }), { filled: 0, total: 10 });
  for (const rating of [null, { value: null, scale: 5, label: "" }, { value: 4, scale: null, label: "好" }, { value: 80, scale: 100, label: "" }, { value: 6, scale: 5, label: "" }, { value: -1, scale: 5, label: "" }, { value: 4, scale: 4.5, label: "" }]) {
    assert.equal(ratingDots(rating), null, JSON.stringify(rating));
  }
  assert.equal(progressWidth(75), "75%");
  assert.equal(progressWidth(0), "0%");
  for (const percent of [null, -1, 101, Number.NaN]) assert.equal(progressWidth(percent), null, String(percent));
});

test("the line under a title is made of whole facts, so it can wrap between them", () => {
  const book = { ...fixtureItems.book[0]!, authors: ["甲", "乙"], status: "reading" as const, progressPercent: 40, personalRating: null };
  // Several authors stay one piece; an unknown value leaves no empty piece behind.
  assert.deepEqual(cardParts(book), ["甲、乙", "40%"]);
  assert.deepEqual(cardParts({ ...book, authors: [], progressPercent: null }), []);
  // A film says only its rating, "未评分" when it has none, so every card in a row is the same height.
  assert.deepEqual(cardParts({ ...fixtureItems.movie[0]!, rating: null }), ["未评分"]);
});

test("a game card names its platforms short in their makers' colours and writes time played plainly", async () => {
  const { cardTimeLabel, coverBadge, platformChip, platformChips } = await import("../src/lib/library.ts");
  assert.deepEqual(platformChip("Nintendo Switch"), { label: "Switch", tone: "nintendo" });
  // Platforms that share a short name are one chip, in the order first named.
  assert.deepEqual(platformChips(["PlayStation 4", "Nintendo 3DS", "PlayStation 5", "New Nintendo 3DS", " "]),
    [{ label: "PlayStation", tone: "playstation" }, { label: "3DS", tone: "nintendo" }]);
  assert.deepEqual(platformChip("Nintendo 3DS"), { label: "3DS", tone: "nintendo" });
  assert.deepEqual(platformChip("PlayStation"), { label: "PlayStation", tone: "playstation" });
  assert.deepEqual(platformChip("Personal Computer"), { label: "PC", tone: "pc" });
  assert.deepEqual(platformChip("Xbox"), { label: "Xbox", tone: "other" });
  // Switch 2 is its own short name, not the long one (F60, 2026-11-22).
  assert.deepEqual(platformChip("Nintendo Switch 2"), { label: "Switch 2", tone: "nintendo" });
  assert.deepEqual(platformChips(["Nintendo Switch", "Nintendo Switch 2"]).map(chip => chip.label), ["Switch", "Switch 2"]);
  // Whole hours from a hundred on, one decimal below; none at all and unknown are left out.
  assert.equal(cardTimeLabel({ value: 1902.9, unit: "hour" }), "1903 小时");
  assert.equal(cardTimeLabel({ value: 100, unit: "hour" }), "100 小时");
  assert.equal(cardTimeLabel({ value: 51.83, unit: "hour" }), "51.8 小时");
  assert.equal(cardTimeLabel({ value: 44, unit: "hour" }), "44 小时");
  assert.equal(cardTimeLabel({ value: 0, unit: "hour" }), null);
  assert.equal(cardTimeLabel(null), null);
  assert.equal(cardTimeLabel({ value: 210, unit: "minute" }), "210 分钟");
  // A time that rounds to nothing is left out as well, never written as "0 小时" (S13-4).
  assert.equal(cardTimeLabel({ value: 0.0167, unit: "hour" }), null);
  assert.equal(cardTimeLabel({ value: 0.04, unit: "hour" }), null);
  assert.equal(cardTimeLabel({ value: 0.05, unit: "hour" }), "0.1 小时");
  assert.equal(cardTimeLabel({ value: 0.94, unit: "hour" }), "0.9 小时");
  assert.equal(cardTimeLabel({ value: 0.4, unit: "minute" }), null);
  // A game's status is on its case's band, not laid over the art (2026-11-23).
  assert.equal(coverBadge({ ...fixtureItems.game[0]!, status: "platinumed" }), null);
});

test("a game's case shows the platform played longest in that maker's case, the others beside it, and its status", async () => {
  const { gameCaseFace } = await import("../src/lib/library.ts");
  const game = { ...fixtureItems.game[0]!, platforms: ["Steam", "PlayStation"], lastPlayedPlatforms: ["Steam"], status: "platinumed" as const };
  const longest = gameCaseFace({ ...game, platformPlayTime: [{ platform: "Steam", time: { value: 2, unit: "hour" } }, { platform: "PlayStation", time: { value: 90, unit: "hour" } }] });
  assert.equal(longest.platform?.label, "PlayStation");
  assert.equal(longest.tone, "playstation");
  assert.equal(longest.ratio, 0.79);
  assert.deepEqual(longest.others, ["Steam"]);
  assert.equal(longest.status, "白金");
  // Without platform times, the platform played last; a Steam case is a DVD case.
  const recent = gameCaseFace(game);
  assert.deepEqual([recent.platform?.label, recent.icon, recent.tone, recent.ratio], ["Steam", "steam", "pc", 0.71]);
  const switch2 = gameCaseFace({ ...game, platforms: ["Nintendo Switch", "Nintendo Switch 2"], lastPlayedPlatforms: ["Switch 2"], status: "clear" });
  assert.deepEqual([switch2.platform?.label, switch2.icon, switch2.tone, switch2.ratio, switch2.status], ["Switch 2", "switch", "nintendo", 0.62, "通关"]);
  // A Switch game with its Switch 2 upgrade names Switch 2 alone, not "也在 Switch".
  assert.deepEqual(switch2.others, []);
  assert.deepEqual(gameCaseFace({ ...game, platforms: ["Nintendo Switch", "Nintendo Switch 2", "Steam"], lastPlayedPlatforms: ["Switch 2"] }).others, ["Steam"]);
  // Nothing recorded: no platform written, a plain case, no status.
  const bare = gameCaseFace({ ...game, platforms: [], lastPlayedPlatforms: null, status: "playing" });
  assert.deepEqual([bare.platform, bare.icon, bare.tone, bare.status, bare.others], [null, null, "pc", null, []]);
  assert.equal(bare.look, null);
});

test("a game's case copies the printed case of its exact platform, and never guesses a PlayStation model", async () => {
  const { gameCaseFace, gameCaseLook } = await import("../src/lib/library.ts");
  assert.deepEqual(["PlayStation 5", "PS5", "playstation5", "PlayStation 4", "PS4", "PlayStation", "Nintendo Switch 2", "Switch 2", "Nintendo Switch", "Steam", "PC", "3DS", "Nintendo 3DS"].map(gameCaseLook),
    ["ps5", "ps5", "ps5", "ps4", "ps4", "ps", "switch2", "switch2", "switch", null, null, "3ds", "3ds"]);
  assert.equal(gameCaseLook(null), null);
  const game = { ...fixtureItems.game[0]!, platforms: ["Steam", "PlayStation 5"], lastPlayedPlatforms: ["PlayStation"], platformPlayTime: null };
  // The last-played label is only "PlayStation"; the case keeps the record's own "PlayStation 5" and is still one PlayStation chip.
  const face = gameCaseFace(game);
  assert.deepEqual([face.look, face.platform?.label, face.tone, face.ratio], ["ps5", "PlayStation", "playstation", 0.79]);
  assert.equal(gameCaseFace({ ...game, platforms: ["PlayStation"] }).look, "ps");
  // The Japanese 3DS case is wider than tall.
  const threeDs = gameCaseFace({ ...game, platforms: ["3DS"], lastPlayedPlatforms: null });
  assert.deepEqual([threeDs.look, threeDs.tone, threeDs.ratio], ["3ds", "nintendo", 1.091]);
});

test("a work's page says when and what in one sentence, and the rest as words of a line", () => {
  const movie = fixtureItems.movie[0]!;
  assert.equal(workSentence({ ...movie, status: "watched" }, "2024 年 7 月 13 日"), "2024 年 7 月 13 日看过");
  assert.equal(workSentence({ ...movie, status: "watched" }, null), "看过，日期未记录");
  assert.equal(workSentence({ ...movie, status: "wishlist" }, null), "想看");
  assert.equal(workSentence({ ...movie, status: "unknown" }, "2024 年 7 月 13 日"), "2024 年 7 月 13 日，状态未记录");
  assert.equal(workSentence({ ...fixtureItems.game[0]!, status: "platinumed" }, undefined), "白金");
  assert.deepEqual([["导演", "凌子风"], ["上映", "1982 年 8 月 18 日"], ["豆瓣评分", "8.5"], ["类型", "电影"], ["最近游玩", "2026 年 10 月 1 日"]].map(([label, value]) => workFactText(label!, value!)),
    ["凌子风 导演", "1982 年 8 月 18 日上映", "豆瓣 8.5", "电影", "最近游玩 2026 年 10 月 1 日"]);
});

test("a game tag's platforms each have an outline when known, Switch 2 sharing the Switch one, the rest none", async () => {
  const { gamePlatformIcon, platformChip } = await import("../src/lib/library.ts");
  const icon = (name: string) => gamePlatformIcon(platformChip(name).label);
  assert.equal(icon("Steam"), "steam");
  assert.equal(icon("steam"), "steam");
  assert.equal(icon("PlayStation 5"), "playstation");
  assert.equal(icon("Nintendo Switch"), "switch");
  assert.equal(icon("Nintendo Switch 2"), "switch");
  assert.equal(icon("New Nintendo 3DS"), "3ds");
  assert.equal(icon("Personal Computer"), "pc");
  assert.equal(icon("Xbox"), null);
  assert.equal(icon("Demo Console"), null);
});

test("book shelf and reading desk helpers derive clean metadata without inventing progress", async () => {
  const { bookCardMeta, bookReadingDays } = await import("../src/lib/library.ts");
  assert.deepEqual(
    bookCardMeta({
      authors: ["王小波"],
      doubanRating: 8.9,
      personalRating: null,
      tags: ["杂文", "文学"],
      progressPercent: 34.6,
      pagesRead: 83,
      totalPages: 240,
    }),
    {
      author: "王小波",
      doubanScore: "8.9",
      personalLabel: null,
      primaryTag: "杂文",
      progressPercent: 34.6,
      progressPages: "83 / 240 页",
    },
  );
  // Without progressPercent, progressPages stays null even when totalPages is known.
  assert.deepEqual(
    bookCardMeta({
      authors: [],
      doubanRating: 9,
      personalRating: { value: 5, scale: 5, label: "★★★★★" },
      tags: [],
      progressPercent: null,
      pagesRead: null,
      totalPages: 308,
    }),
    {
      author: null,
      doubanScore: "9.0",
      personalLabel: "5 / 5",
      primaryTag: null,
      progressPercent: null,
      progressPages: null,
    },
  );
  assert.equal(bookReadingDays({ start: "2022-07-04", end: "2022-07-18", precision: "date" }, "Asia/Shanghai"), 15);
  assert.equal(bookReadingDays({ start: "2022-07-04", end: "2022-07-04", precision: "date" }, "Asia/Shanghai"), null);
  assert.equal(bookReadingDays({ start: "2022-07-04", end: null, precision: "date" }, "Asia/Shanghai"), null);
});
