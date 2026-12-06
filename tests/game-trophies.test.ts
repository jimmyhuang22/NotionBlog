import test from "node:test";
import assert from "node:assert/strict";
import { earnedByMonth, earnedGradeCounts, earnedPlatinum, earnedWithin, missingTrophies, rarestEarned, rarityTier, readTrophyAnchor, recentEarned, setPercent, setPlatinum, sortEarnedByRarity, trophyAnchors, trophyDay, trophyPlatformIcon, trophyPlatformTone, trophySetsOf, trophySpan, type Trophy } from "../src/lib/game-trophies.ts";

const counts = (earned: number, total: number) => ({ earned, total });
const grades = { platinum: counts(0, 1), gold: counts(1, 3), silver: counts(4, 8), bronze: counts(10, 18) };
const trophy = (id: string, extra: Partial<Trophy> = {}): Trophy => ({ id, name: id, detail: null, grade: "bronze", icon: null, earned: false, earnedDate: null, rarityPercent: null, hidden: false, ...extra });

test("trophy sets: absent or unreadable responses show nothing", () => {
  assert.deepEqual(trophySetsOf(null), []);
  assert.deepEqual(trophySetsOf({ item: {}, document: null }), []);
  assert.deepEqual(trophySetsOf({ trophySets: "x" }), []);
  // No zero for an unknown count, no set with nothing in it, no earned beyond the total.
  assert.deepEqual(trophySetsOf({ trophySets: [{ id: "a", platform: "PS5", earned: null, total: 10 }, { id: "b", platform: "PS5", earned: 0, total: 0 }, { id: "c", platform: "PS5", earned: 11, total: 10 }] }), []);
});

test("trophy sets: the step-one shape is read as given, every set kept apart", () => {
  const sets = trophySetsOf({ trophySets: [
    { id: "psn:1", platform: "PS4", earned: 15, total: 30, progressPercent: 46, grades },
    { id: "steam:2", platform: "Steam", earned: 6, total: 30, progressPercent: null },
  ] });
  assert.equal(sets.length, 2);
  assert.deepEqual(sets[0], { id: "psn:1", platform: "PS4", earned: 15, total: 30, progressPercent: 46, grades });
  assert.equal(sets[1]!.grades, undefined);
  assert.equal(setPercent(sets[0]!), 46);
  assert.equal(setPercent(sets[1]!), 20);
});

test("trophy sets: incomplete grades are dropped, not filled in", () => {
  const [set] = trophySetsOf({ trophySets: [{ id: "a", platform: "PS5", earned: 1, total: 2, progressPercent: 50, grades: { gold: counts(1, 1), bronze: counts(0, 1) } }] });
  assert.equal(set!.grades, undefined);
});

test("trophies: a hidden one not yet earned loses its name, description and icon", () => {
  const icon = { id: "i", src: "/media/v2/a1.00", alt: "", width: 64, height: 64 };
  const [set] = trophySetsOf({ trophySets: [{ id: "a", platform: "PS5", earned: 1, total: 2, progressPercent: 50, trophies: [
    { id: "t1", name: "结局", detail: "走进结局", grade: "gold", icon, earned: false, earnedDate: "2025-01-01", rarityPercent: 12.5, hidden: true },
    { id: "t2", name: "开场", detail: "走出洞窟", grade: "bronze", icon, earned: true, earnedDate: "2025-01-02", rarityPercent: 80, hidden: true },
  ] }] });
  const [veiled, shown] = set!.trophies!;
  assert.deepEqual([veiled!.name, veiled!.detail, veiled!.icon, veiled!.earnedDate], [null, null, null, null]);
  assert.equal(shown!.name, "开场");
  assert.equal(shown!.icon?.src, "/media/v2/a1.00");
});

test("trophies: only site media is used for icons, and only a day for dates", () => {
  const row = (icon: unknown, earnedDate: unknown) => trophySetsOf({ trophySets: [{ id: "a", platform: "Steam", earned: 1, total: 1, progressPercent: 100,
    trophies: [{ id: "t", name: "n", detail: null, grade: null, icon, earned: true, earnedDate, rarityPercent: 3, hidden: false }] }] })[0]!.trophies![0]!;
  assert.equal(row({ src: "https://cdn.example/x.jpg" }, "2025-01-01").icon, null);
  assert.equal(row({ src: "//cdn.example/x.jpg" }, "2025-01-01").icon, null);
  assert.equal(row({ src: "/media/v2/a1.00" }, "2025-01-01T10:20:00Z").earnedDate, null);
});

test("trophies: a list with an unreadable row is not shown in part", () => {
  const [set] = trophySetsOf({ trophySets: [{ id: "a", platform: "PS5", earned: 1, total: 2, progressPercent: 50, trophies: [{ id: "t1", earned: true }, { name: "no id" }] }] });
  assert.equal(set!.trophies, undefined);
});

test("rarity tiers follow the round-two thresholds", () => {
  assert.deepEqual([2.1, 5, 9.9, 18.3, 23.9, 50, 74.9].map(rarityTier), ["极稀有", "极稀有", "很稀有", "稀有", "少见", "少见", "常见"]);
});

test("ordering: rarest earned, recent first, months, missing by grade", () => {
  const list = [
    trophy("a", { earned: true, earnedDate: "2022-04-28", rarityPercent: 23.9, grade: "gold" }),
    trophy("b", { earned: true, earnedDate: "2025-11-25", rarityPercent: 36.4 }),
    trophy("c", { earned: true, earnedDate: "2022-04-03", rarityPercent: 18.3 }),
    trophy("d", { earned: true, earnedDate: null, rarityPercent: null }),
    trophy("e", { rarityPercent: 60, grade: "silver" }),
    trophy("f", { rarityPercent: 10, grade: "platinum" }),
    trophy("g", { rarityPercent: 70, grade: "silver" }),
  ];
  // Only a fifth of players or fewer make a card (2026-11-23); the ranking itself is unchanged.
  assert.deepEqual(rarestEarned(list).map(t => t.id), ["c"]);
  assert.deepEqual(rarestEarned(list, 3, 100).map(t => t.id), ["c", "a", "b"]);
  assert.deepEqual(recentEarned(list).map(t => t.id), ["b", "a", "c", "d"]);
  assert.deepEqual(earnedByMonth(list).map(group => [group.label, group.trophies.length]), [["2025 年 11 月", 1], ["2022 年 4 月", 2], ["日期未记录", 1]]);
  assert.deepEqual(missingTrophies(list).map(t => t.id), ["f", "g", "e"]);
  assert.equal(earnedPlatinum(list), null);
  assert.equal(earnedPlatinum([trophy("p", { grade: "platinum", earned: true })])?.id, "p");
});

test("labels: day without a time, platform tones", () => {
  assert.equal(trophyDay("2025-11-02"), "2025 年 11 月 2 日");
  assert.equal(trophyDay("2025-11-02", false), "11 月 2 日");
  assert.deepEqual(["PS4", "PS5", "PlayStation", "Steam", "Xbox"].map(trophyPlatformTone), ["playstation", "playstation", "playstation", "pc", "other"]);
});

test("when the trophies came: first day and the platinum's day counted from it, else first to last", () => {
  const got = (id: string, earnedDate: string | null, extra: Partial<Trophy> = {}) => trophy(id, { earned: true, earnedDate, ...extra });
  const line = (trophies: Trophy[]) => trophySpan(trophies)?.parts.map(part => part.text).join("") ?? null;
  // The platinum on the twelfth day, both ends counted, as the date strip counts "共 12 天".
  assert.equal(line([got("a", "2023-01-24"), got("b", "2023-01-30"), got("p", "2023-02-04", { grade: "platinum" })]), "2023 年 1 月 24 日拿到第一个，第 12 天拿到白金");
  assert.equal(trophySpan([got("a", "2023-01-24"), got("p", "2023-02-04", { grade: "platinum" })])!.platinum, true);
  assert.equal(line([got("a", "2023-01-24"), got("p", "2023-01-24", { grade: "platinum" })]), "2023 年 1 月 24 日拿到第一个，当天拿到白金");
  // Without a platinum: first to last, the year written again only when it changed; undated ones are not counted.
  assert.equal(line([got("a", "2021-03-18"), got("b", "2021-07-20"), got("c", null), trophy("d")]), "2021 年 3 月 18 日到 7 月 20 日拿到 2 个");
  assert.equal(line([got("a", "2021-12-30"), got("b", "2022-01-02")]), "2021 年 12 月 30 日到 2022 年 1 月 2 日拿到 2 个");
  assert.equal(line([got("a", "2021-03-18"), got("b", "2021-03-18")]), "2021 年 3 月 18 日拿到 2 个");
  assert.equal(line([got("a", "2021-03-18")]), "2021 年 3 月 18 日拿到 1 个");
  // A platinum without a day says nothing of its day; nothing dated, no line.
  assert.equal(line([got("a", "2021-03-18"), got("p", null, { grade: "platinum" })]), "2021 年 3 月 18 日拿到 1 个");
  assert.equal(trophySpan([got("a", null), trophy("b")]), null);
  assert.equal(trophySpan([]), null);
});

test("platinum sets and platform outlines", () => {
  assert.equal(setPlatinum({ id: "a", platform: "PS5", earned: 53, total: 53, progressPercent: 100, grades: { ...grades, platinum: counts(1, 1) } }), true);
  assert.equal(setPlatinum({ id: "a", platform: "PS4", earned: 16, total: 53, progressPercent: 26, grades }), false);
  // Without grade counts the list tells; a Steam set has neither and is never platinum.
  assert.equal(setPlatinum({ id: "a", platform: "PS5", earned: 2, total: 2, progressPercent: null, trophies: [trophy("p", { grade: "platinum", earned: true })] }), true);
  assert.equal(setPlatinum({ id: "s", platform: "Steam", earned: 53, total: 53, progressPercent: 100 }), false);
  assert.deepEqual(["PS4", "PS5", "PS3", "PlayStation", "Steam", "steam", "Xbox"].map(trophyPlatformIcon), ["playstation", "playstation", "playstation", "playstation", "steam", "steam", null]);
});

test("trophies within the owner's dates: a count only when every dated one falls inside", () => {
  const got = (id: string, earnedDate: string | null) => trophy(id, { earned: true, earnedDate });
  const list = [got("a", "2026-04-26"), got("b", "2026-05-31"), got("c", "2026-06-10"), got("d", null), trophy("e")];
  assert.equal(earnedWithin(list, "2026-04-26", "2026-06-10"), 3);
  assert.equal(earnedWithin(list, "2026-04-27", "2026-06-10"), null);
  assert.equal(earnedWithin(list, "2026-04-26", "2026-06-09"), null);
  assert.equal(earnedWithin([got("a", "2026-04-26")], "2026-04-26", "2026-04-26"), 1);
  assert.equal(earnedWithin([got("a", null), trophy("b")], "2026-01-01", "2026-12-31"), null);
});

test("trophy anchors: one per set from the platform's letters, a repeat numbered, and read back from the address", () => {
  const anchors = trophyAnchors([{ platform: "PS4" }, { platform: "PS5" }, { platform: "Steam" }, { platform: "Steam" }, { platform: "任天堂" }]);
  assert.deepEqual(anchors, ["trophies-ps4", "trophies-ps5", "trophies-steam", "trophies-steam-2", "trophies-5"]);
  assert.deepEqual(readTrophyAnchor("#trophies", anchors), { set: null });
  assert.deepEqual(readTrophyAnchor("#trophies-ps5", anchors), { set: 1 });
  assert.deepEqual(readTrophyAnchor("#trophies-steam-2", anchors), { set: 3 });
  assert.equal(readTrophyAnchor("", anchors), null);
  assert.equal(readTrophyAnchor("#block-abc", anchors), null);
  assert.equal(readTrophyAnchor("#trophies-xbox", anchors), null);
  assert.equal(readTrophyAnchor("#%E0%A4%A", anchors), null);
});

test("expanded trophy filters: rarity sort puts rarest first and grade counts omit zero and platinum", () => {
  const list = [
    trophy("p", { grade: "platinum", earned: true, rarityPercent: 1.2, earnedDate: "2025-10-10" }),
    trophy("a", { grade: "bronze", earned: true, rarityPercent: 40, earnedDate: "2025-10-08" }),
    trophy("b", { grade: "gold", earned: true, rarityPercent: 4.5, earnedDate: "2025-10-02" }),
    trophy("c", { grade: "gold", earned: true, rarityPercent: null, earnedDate: "2025-10-09" }),
    trophy("d", { grade: "silver", earned: false, rarityPercent: 2.0 }),
    trophy("e", { grade: null, earned: true, rarityPercent: 8.0, earnedDate: "2025-10-05" }),
  ];
  assert.deepEqual(sortEarnedByRarity(list).map(item => item.id), ["p", "b", "e", "a", "c"]);
  assert.deepEqual(earnedGradeCounts(list), [{ grade: "gold", count: 2 }, { grade: "bronze", count: 1 }]);
  assert.deepEqual(earnedGradeCounts([trophy("s", { grade: null, earned: true })]), []);
});
