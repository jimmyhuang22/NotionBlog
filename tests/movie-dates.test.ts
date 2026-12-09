import test from "node:test";
import assert from "node:assert/strict";
import type { DateRange } from "../contracts/content.ts";
import { filmDetailMeta, filmTimelineData } from "../src/lib/movie-dates.ts";

const day = (iso: string): DateRange => ({ start: iso, end: null, precision: "date" });

test("filmDetailMeta keeps all non-TOP250 genres and formats status text cleanly", () => {
  assert.deepEqual(
    filmDetailMeta({ mediaType: "剧集", tags: ["豆瓣TOP250", "剧情", "犯罪", "惊悚"], status: "watched" }, 3),
    { kindLabel: "剧集", genres: ["剧情", "犯罪", "惊悚"], isTop250: true, statusText: "看过 3 次", viewingCount: 3 },
  );
  assert.deepEqual(
    filmDetailMeta({ mediaType: null, tags: ["动画", "奇幻"], status: "watched" }, 1),
    { kindLabel: "电影", genres: ["动画", "奇幻"], isTop250: false, statusText: "看过", viewingCount: 1 },
  );
  assert.deepEqual(
    filmDetailMeta({ mediaType: "电影", tags: ["豆瓣 TOP 250", "科幻"], status: "wishlist" }, 0),
    { kindLabel: "电影", genres: ["科幻"], isTop250: true, statusText: "想看", viewingCount: 0 },
  );
});

test("filmTimelineData handles single-year, multi-watch, and wishlist boundary cases", () => {
  // Same year: release + single watch collapses shared year into oneYear header.
  const sameYear = filmTimelineData({ mediaType: "电影", releaseDate: day("2025-01-29"), status: "watched" }, [day("2025-01-30")], "Asia/Shanghai");
  assert.ok(sameYear);
  assert.equal(sameYear.folded, false);
  assert.equal(sameYear.oneYear, 2025);
  assert.equal(sameYear.steps.length, 2);
  assert.equal(sameYear.steps[0]!.label, "上映");
  assert.equal(sameYear.steps[0]!.gap, "1 天后");
  assert.equal(sameYear.steps[1]!.label, "看过");

  // Series uses 首播 label; 4 viewings + release = 5 nodes stays flat (not folded).
  const flatMax = filmTimelineData(
    { mediaType: "剧集", releaseDate: day("2009-03-08"), status: "watched" },
    [day("2021-01-01"), day("2022-02-02"), day("2023-03-03"), day("2024-04-04")],
    "Asia/Shanghai",
  );
  assert.ok(flatMax);
  assert.equal(flatMax.folded, false);
  assert.equal(flatMax.steps.length, 5);
  assert.equal(flatMax.steps[0]!.label, "首播");
  assert.equal(flatMax.steps[4]!.label, "第 4 刷");

  // Wishlist with release date shows release only; without release date returns null.
  const wishWithRelease = filmTimelineData({ mediaType: "电影", releaseDate: day("1968-05-12"), status: "wishlist" }, [day("2024-01-01")], "Asia/Shanghai");
  assert.ok(wishWithRelease);
  assert.equal(wishWithRelease.steps.length, 1);
  assert.equal(wishWithRelease.steps[0]!.label, "上映");
  assert.equal(filmTimelineData({ mediaType: "电影", releaseDate: null, status: "wishlist" }, [], "Asia/Shanghai"), null);

  // Watched without any dates still states an unrecorded watch step.
  const undated = filmTimelineData({ mediaType: "电影", releaseDate: null, status: "watched" }, [], "Asia/Shanghai");
  assert.ok(undated);
  assert.equal(undated.steps.length, 1);
  assert.equal(undated.steps[0]!.date, null);
});

test("filmTimelineData folds 5+ rewatches (6+ nodes) into a 3-node spine and complete viewing log", () => {
  const twenty = Array.from({ length: 20 }, (_, i) => day(`${2006 + i}-05-${String((i % 20) + 1).padStart(2, "0")}`));
  const folded = filmTimelineData({ mediaType: "电影", releaseDate: day("1997-08-17"), status: "watched" }, twenty, "Asia/Shanghai");
  assert.ok(folded);
  assert.equal(folded.folded, true);
  assert.equal(folded.viewingCount, 20);
  assert.equal(folded.steps.length, 3);
  assert.equal(folded.steps[0]!.label, "上映");
  assert.equal(folded.steps[1]!.label, "第 1 刷");
  assert.equal(folded.steps[1]!.foldCount, 18);
  assert.equal(folded.steps[2]!.label, "第 20 刷（最近）");
  assert.equal(folded.allViewings.length, 20);
  assert.equal(folded.allViewings[0]!.index, 1);
  assert.equal(folded.allViewings[0]!.gap, "首刷");
  assert.equal(folded.allViewings[19]!.index, 20);
  assert.ok(folded.totalSpan);

  // 5 viewings + release (6 nodes) also folds cleanly (3 intermediate rewatches).
  const five = [day("2020-01-01"), day("2021-01-01"), day("2022-01-01"), day("2023-01-01"), day("2024-01-01")];
  const foldedFive = filmTimelineData({ mediaType: "电影", releaseDate: day("2019-01-01"), status: "watched" }, five, "Asia/Shanghai");
  assert.ok(foldedFive);
  assert.equal(foldedFive.folded, true);
  assert.equal(foldedFive.steps[1]!.foldCount, 3);
  assert.equal(foldedFive.allViewings.length, 5);
});
