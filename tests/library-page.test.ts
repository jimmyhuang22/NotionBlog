import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { fixtureItems } from "../fixtures/content.ts";
import { CONTENT_KINDS, defaultContentFeatures, type ContentFeatures } from "../config/features.ts";
import { WEBSITE_SCHEMA_DIGEST, type WebsiteRecord } from "../contracts/website-sync.ts";
import type { StoredMedia } from "../contracts/sync.ts";
import type { ContentRepository } from "../contracts/repository.ts";
import { createContentService, createFeatureGatedRepository } from "../src/lib/content/factory.ts";
import { contentListResponse, libraryYearsResponse } from "../src/lib/content/http.ts";
import { readLibraryFirstPageFrom } from "../src/lib/content/library-page.ts";
import { createLibraryPageReader, readLibraryPageMode, LIBRARY_SELECTED_SQL, LIBRARY_SELECTORS_SQL } from "../src/server/database/library-page.ts";
import { createLibraryDisplayPreparation } from "../src/server/database/library-display.ts";
import { createWebsiteDatabaseRepository } from "../src/server/database/website-repository.ts";
import { createWebsiteWriter } from "../src/server/database/website-writer.ts";
import { configDigest, mediaIdentity, validateWebsiteRecord } from "../src/server/database/website-validation.ts";
import { scopedReader } from "../src/server/database/scoped-reads.ts";
import type { SqlExecutor } from "../src/server/database/sql.ts";
import { databaseDisplayProjectionSql } from "../src/server/media/display.ts";
import { displayProjectionSql } from "../src/server/self-hosted-media/projection.ts";
import { withContentReadBudget } from "../src/server/content-read-budget.ts";
import scoped from "../database/scoped-read-protocol.json" with { type: "json" };
import publication from "../database/publication-protocol.json" with { type: "json" };
import protocol from "../database/library-page-protocol.json" with { type: "json" };
const all = Object.fromEntries(CONTENT_KINDS.map(kind => [kind, true])) as ContentFeatures;
const failYears = () => { throw Error("optional year computation failed"); };

async function setup() {
  const db = await PGlite.create();
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;");
  for (const path of ["database/migrations/001_content.sql", "database/website-migrations/001_website.sql",
    ...[publication.migration, scoped.migration, scoped.searchMigration, scoped.traversalMigration, protocol.migration].map(m => "supabase/migrations/" + m.file)])
    await db.exec(await readFile(new URL("../" + path, import.meta.url), "utf8"));
  assert.equal(createHash("sha256").update(await readFile(new URL("../supabase/migrations/" + protocol.migration.file, import.meta.url))).digest("hex"), protocol.migration.sha256);
  await db.query("UPDATE nb_v2.state SET schema_digest=$1", [WEBSITE_SCHEMA_DIGEST]);
  await db.query("UPDATE nb_publication.state SET migration_digest=$1", [publication.migration.sha256]);
  for (const [i, p] of [scoped.migration, scoped.searchMigration, scoped.traversalMigration].entries())
    await db.query("UPDATE nb_read.migrations SET digest=$1 WHERE version=$2", [p.sha256, i + 1]);
  await db.query("UPDATE nb_library.state SET migration_digest=$1", [protocol.migration.sha256]);
  const role = (name: string): SqlExecutor => ({ query: <T>(sql: string, values?: unknown[]) => db.transaction(async tx => {
    await tx.exec(`SET LOCAL ROLE ${name}`); return tx.query<T>(sql, values);
  }) });
  const reader = role("nb_reader"), writer = createWebsiteWriter(role("nb_writer"));
  const sources = ["movie", "book", "game"].map(kind => ({ key: kind, kind, mode: "all", dataSourceId: "synthetic-" + kind, databaseParentId: null, pageId: null }));
  const digest = configDigest(sources);
  await db.query("SELECT nb_v2_api.configure_policy($1,600,$2::jsonb,'[]')", [digest, JSON.stringify(sources)]);
  const records: WebsiteRecord[] = [];
  for (const kind of ["movie", "book", "game"] as const) for (let i = 0; i < 9; i++) {
    const id = `${kind}-${i}`;
    records.push({ detail: { item: { ...structuredClone(fixtureItems[kind][0]), id, slug: id, title: `Title ${i % 3}`, href: `/library/${kind}s/${id}`, cover: null },
      document: { toc: [], completeness: "complete", blocks: [{ id: "body", type: "paragraph", text: [{ text: "SYNTHETIC_BODY_EXCLUDED" }] }] } },
    evidence: { sourceKey: kind, dataSourceId: "synthetic-" + kind, databaseParentId: null, courseId: null, parentId: null, ordinal: i } });
  }
  const game = records.find(record => record.detail.item.id === "game-0")!.detail.item;
  if (game.kind === "game") {
    game.lastPlayedPlatforms = ["Steam"];
    game.lastPlayedDate = { start: "2026-11-22", end: null, precision: "date" };
  }
  const sha256 = "b".repeat(64), assetId = mediaIdentity("movie-0", "cover", sha256);
  const media: StoredMedia = { assetId, ownerPageId: "movie-0", sha256, objectKey: "sha256/" + sha256, mime: "image/png", byteSize: 23, width: 1, height: 1 };
  records[0].detail.item.cover = { id: assetId, src: "/media/v2/" + assetId, alt: "Synthetic cover", width: 1, height: 1 };
  const lease = await writer.begin(randomUUID(), digest);
  await writer.stage(lease, records, [media]); await writer.promote(lease, { records: records.length, media: 1, complete: true });
  await role("nb_writer").query("SELECT nb_publication_api.activate($1)", [lease.runId]);
  const repo = (mode: "qualified" | "published" = "qualified", sql = reader) => createWebsiteDatabaseRepository(scopedReader(sql, mode), { scoped: true });
  return { db, role, reader, records, media, lease, repo };
}

test("compact game pages carry play platforms with either selector version and reject raw platform data", async t => {
  const h = await setup();
  t.after(() => h.db.close());
  const record = h.records.find(record => record.detail.item.id === "game-0")!;
  validateWebsiteRecord(record);
  for (const invalid of [["PS5"], ["Steam", "Steam"], ["2026-11-22T00:00:00Z"], []]) {
    const changed = structuredClone(record);
    Object.assign(changed.detail.item, { lastPlayedPlatforms: invalid });
    assert.throws(() => validateWebsiteRecord(changed), /Invalid synchronization payload/);
  }
  const invalidDate = structuredClone(record);
  Object.assign(invalidDate.detail.item, { lastPlayedDate: null });
  assert.throws(() => validateWebsiteRecord(invalidDate), /Invalid synchronization payload/);

  const read = createLibraryPageReader(h.reader, { mode: "published" });
  const selectorSQL = () => h.reader.query<{ result: { records: { item: Record<string, unknown> }[] } }>(
    LIBRARY_SELECTORS_SQL, ["published", "game", protocol.migration.sha256]);
  const selectors = async () => (await selectorSQL()).rows[0].result.records.find(row => row.item.id === "game-0")!.item;
  const page = () => read("game", { limit: 20 });
  assert.equal(Object.hasOwn(await selectors(), "lastPlayedPlatforms"), false);
  assert.deepEqual((await page()).page.items.find(game => game.id === "game-0")!.lastPlayedPlatforms, ["Steam"]);

  const migration = await readFile(new URL(`../database/library-page-migrations/${protocol.playPlatformsMigration.file}`, import.meta.url));
  assert.equal(createHash("sha256").update(migration).digest("hex"), protocol.playPlatformsMigration.sha256);
  await h.db.exec(migration.toString());
  assert.deepEqual((await selectors()).lastPlayedPlatforms, ["Steam"]);
  assert.deepEqual((await page()).page.items.find(game => game.id === "game-0")!.lastPlayedPlatforms, ["Steam"]);
  await assert.rejects(h.role("nb_reader").query("SELECT nb_library.selector('{}')"), /permission denied/);
});

test("live library SSR: permissions, cursor/year equivalence, display barrier and fail-closed protocol", async () => {
  const h = await setup();
  try {
    for (const mode of ["qualified", "published"] as const) for (const kind of ["movie", "book", "game"] as const)
      for (const order of ["title-asc", "date-desc", "date-asc"] as const) for (const year of [undefined, 2026, 9999, "undated"] as const) {
        const q = { limit: 3, order, ...(year === undefined ? {} : { year }) }, base = h.repo(mode);
        for (const failure of [false, true]) {
          if (failure) base.getLibraryYears = async () => failYears();
          const read = createLibraryPageReader(h.reader, { mode, ...(failure ? { computeYears: failYears } : {}) });
          const result = await read(kind, q), old = await readLibraryFirstPageFrom(base, base, kind, q);
          assert.deepEqual(result, old);
          if (result.page.nextCursor) {
            const next = { ...q, cursor: result.page.nextCursor, ...(result.year === null ? { year: undefined } : { year: result.year }) };
            assert.deepEqual((await read(kind, next)).page, await base.list(kind, next));
          }
          assert.ok(!JSON.stringify(result).includes("SYNTHETIC_BODY_EXCLUDED"));
        }
      }
    const read = createLibraryPageReader(h.reader, { mode: "qualified" });
    const service = createContentService({ provider: "database", features: all, databaseRepository: { ...h.repo(), readLibraryPage: read } }).repository;
    assert.deepEqual(await readLibraryFirstPageFrom(service, h.repo(), "movie"), await read("movie"));
    let calls = 0;
    const counted: SqlExecutor = { query: (sql, values) => { calls++; return h.reader.query(sql, values); } };
    const live = { ...h.repo(), readLibraryPage: createLibraryPageReader(counted, { mode: "qualified" }) };
    const disabled = createFeatureGatedRepository(live, defaultContentFeatures);
    assert.equal((await readLibraryFirstPageFrom(disabled, disabled, "movie")).page.total, 0); assert.equal(calls, 0);
    await assert.rejects(readLibraryFirstPageFrom(disabled, disabled, "movie", { year: 0 }), { code: "INVALID_QUERY" });
    await readLibraryFirstPageFrom(live, h.repo(), "movie"); await readLibraryFirstPageFrom(live, h.repo(), "movie"); assert.equal(calls, 4);
    await assert.rejects(readLibraryFirstPageFrom({ ...live, readLibraryPage: async () => { throw Error("final check failed"); } },
      { ...h.repo(), list: async () => assert.fail("must not fall back") }, "movie"), /final check failed/);
    for (const name of ["anon", "authenticated", "service_role", "nb_writer"]) {
      await assert.rejects(h.role(name).query("SELECT nb_library_api.read_selectors($1,$2,$3)", ["qualified", "movie", protocol.migration.sha256]));
    }
    await assert.rejects(h.reader.query("SELECT nb_library.selector('{}')"));
    await assert.rejects(h.reader.query("SELECT * FROM nb_library.state"));
    await h.db.exec("UPDATE nb_library.state SET migration_digest=NULL");
    await assert.rejects(read("movie"), { code: "CONTENT_UNAVAILABLE" });
    await h.db.query("UPDATE nb_library.state SET migration_digest=$1", [protocol.migration.sha256]);
    const store = { manifest: async () => ({ assets: [{ assetId: h.media.assetId, base: { width: 1, height: 1 } }] }) };
    const local = createLibraryDisplayPreparation(db => displayProjectionSql(db, store as unknown as Parameters<typeof displayProjectionSql>[1]));
    const asset = { assetId: h.media.assetId, ownerPageId: h.media.ownerPageId, sourceSha256: h.media.sha256, sourceFingerprint: "c".repeat(64),
      base: { sha256: "d".repeat(64), byteSize: 123, mime: "image/webp", width: 1, height: 1 }, variants: {} };
    let mappings = 0;
    const mapping: SqlExecutor = { async query<T>(sql: string, values?: unknown[]) {
      mappings++; assert.equal(sql, "SELECT nb_display_api.read_assets($1,$2::text[],$3,$4) AS result");
      assert.deepEqual(values?.slice(0, 3), [h.lease.runId, [h.media.assetId], "qualified"]);
      const revision = (await h.db.query<{ revision: string }>("SELECT revision::text FROM nb_v2.state")).rows[0].revision;
      return { rows: [{ result: { runId: h.lease.runId, revision, assets: [asset] } }] as T[] };
    } };
    const cloud = createLibraryDisplayPreparation(db => databaseDisplayProjectionSql(db, mapping, "qualified"));
    calls = 0;
    const cloudResult = await createLibraryPageReader(counted, { mode: "qualified", prepareDelivery: cloud })("movie", { limit: 3, order: "title-asc" });
    assert.equal(calls, 3); assert.equal(mappings, 1); assert.equal(cloudResult.page.items[0].cover?.delivery?.mode, "display-only");
    for (const prepare of [local, cloud]) {
      for (const failure of [false, true]) {
        const run = createLibraryPageReader(h.reader, { mode: "qualified", ...(failure ? { computeYears: failYears } : {}), prepareDelivery: async p => {
          const hints = await prepare(p); await h.db.query("SELECT nb_v2_api.set_denied($1,true)", ["movie-0"]); return hints;
        } });
        await assert.rejects(run("movie", { limit: 3, order: "title-asc" }), { code: "INVALID_QUERY" });
        await h.db.query("SELECT nb_v2_api.set_denied($1,false)", ["movie-0"]);
      }
    }
    const removed = await createLibraryPageReader(h.reader, { mode: "qualified", prepareDelivery: async p => {
      const hints = await local(p); await h.db.query("DELETE FROM nb_v2.media WHERE run_id=$1", [h.lease.runId]); return hints;
    } })("movie", { limit: 3, order: "title-asc" });
    assert.equal(removed.page.items[0].cover, null);
    // Empty failed-year pages still run their final authorization; SQL failures cannot degrade.
    let selected = 0;
    const broken: SqlExecutor = { query: (sql, values) => { if (sql === LIBRARY_SELECTED_SQL) { selected++; throw Error("final SQL failed"); } return h.reader.query(sql, values); } };
    await assert.rejects(createLibraryPageReader(broken, { mode: "qualified", computeYears: failYears })("movie", { year: 9999 }), { code: "CONTENT_UNAVAILABLE" }); assert.equal(selected, 1);
    const abort = new AbortController();
    await assert.rejects(withContentReadBudget(abort.signal, () => createLibraryPageReader(h.reader, { mode: "qualified", computeYears: () => { abort.abort(); return failYears(); } })("movie")), { code: "CONTENT_UNAVAILABLE" });
  } finally { await h.db.close(); }
});

test("library opt-in and SSR entry stay independent of completed DTO caching", async () => {
  assert.equal(readLibraryPageMode(undefined), false); assert.equal(readLibraryPageMode("legacy"), false); assert.equal(readLibraryPageMode("compact"), true);
  assert.throws(() => readLibraryPageMode("on"), { code: "MISCONFIGURED" });
  const index = await readFile(new URL("../src/lib/content/index.ts", import.meta.url), "utf8");
  assert.ok(!index.slice(index.indexOf("const uncachedRepository"), index.indexOf("/** Full eligible timeline")).includes("readLibraryPage"));
  const page = await readFile(new URL("../src/app/library/[type]/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("await readLibraryFirstPage(section.kind"));
  const noRead = { list: async () => assert.fail("invalid query must be rejected first") } as unknown as ContentRepository;
  await assert.rejects(readLibraryFirstPageFrom(noRead, noRead, "movie", { limit: 0 }), { code: "INVALID_QUERY" });
});

test("published library HTTP and SSR pages prepare only selected covers and reject concurrent withdrawal", async t => {
  const h = await setup();
  t.after(() => h.db.close());
  const id = (label: string) => mediaIdentity("game-0", label, "c".repeat(64));
  const addCover = async (owner: string, field: "cover" | "boxArt", assetId: string, width: number, height: number) => {
    await h.db.query("INSERT INTO nb_v2.media VALUES($1,$2,$3,'{}')", [h.lease.runId, assetId, owner]);
    await h.db.query("UPDATE nb_v2.records SET item=item || $1::jsonb WHERE run_id=$2 AND id=$3", [
      JSON.stringify({ [field]: { id: assetId, src: "/media/v2/" + assetId, alt: "", width, height } }), h.lease.runId, owner,
    ]);
  };
  await addCover("game-0", "cover", id("wide"), 800, 450);
  await addCover("game-0", "boxArt", id("upright"), 400, 550);
  await addCover("game-3", "cover", id("off-page"), 800, 450);
  await h.db.query(`UPDATE nb_v2.records SET item=item || '{"playedDate":{"start":"2024-12-31","end":"2025-01-01","precision":"date"}, "status":"platinumed", "platforms":["PlayStation 4","PlayStation 5","Steam"]}'::jsonb
    WHERE run_id=$1 AND id='game-0'`, [h.lease.runId]);

  const lookups: string[][] = [];
  let withdraw = false;
  const mapping: SqlExecutor = { async query<T>(sql: string, values?: unknown[]) {
    assert.match(sql, /nb_display_api\.read_assets/);
    const ids = values![1] as string[];
    lookups.push(ids);
    const { revision } = (await h.db.query<{ revision: string }>("SELECT revision::text FROM nb_v2.state")).rows[0];
    if (withdraw) {
      withdraw = false;
      await h.db.query("SELECT nb_v2_api.set_denied($1,true)", ["game-0"]);
    }
    const assets = ids.map(assetId => ({ assetId, ownerPageId: "game-0", sourceSha256: "c".repeat(64), sourceFingerprint: "d".repeat(64),
      base: { sha256: "e".repeat(64), byteSize: 42, mime: "image/webp", width: 800, height: 450 }, variants: {} }));
    return { rows: [{ result: { runId: h.lease.runId, revision, assets } }] as T[] };
  } };
  const decorate = (sql: SqlExecutor) => databaseDisplayProjectionSql(sql, mapping, "published");
  const raw = scopedReader(h.reader, "published");
  let catalogueReads = 0;
  const measured: SqlExecutor = { query(sql, values) {
    if (sql.includes("nb_v2_api.read_content(")) catalogueReads++;
    return raw.query(sql, values);
  } };
  const legacy = createWebsiteDatabaseRepository(decorate(raw), { scoped: true });
  const optimized = createWebsiteDatabaseRepository(decorate(raw), { scoped: true,
    library: { db: measured, prepareDelivery: createLibraryDisplayPreparation(decorate) } });

  const req = (path: string) => new Request("https://example.test" + path);
  const query = { limit: 1, order: "title-asc" as const };
  const reference = await legacy.list("game", query);
  assert.deepEqual(new Set(lookups.pop()), new Set([id("wide"), id("upright"), id("off-page")]));
  assert.ok(reference.nextCursor);
  const actual = await contentListResponse(req("/api/content/game?limit=1&order=title-asc"), "game", optimized, all);
  assert.equal(actual.status, 200);
  assert.deepEqual((await actual.json()).data, reference);
  assert.deepEqual(new Set(lookups.pop()), new Set([id("wide"), id("upright")]));

  const expectedYears = await legacy.getLibraryYears!("game", { status: "completed" });
  lookups.length = 0;
  const years = await libraryYearsResponse(req("/api/library/game/years?status=completed"), "game", optimized, all);
  assert.equal(years.status, 200);
  assert.deepEqual((await years.json()).data, expectedYears);
  assert.ok(expectedYears.years.some(year => year.year === 2025));
  assert.deepEqual(lookups, []);
  const filtered = { status: "completed", platform: "steam" };
  const steamYears = {
    years: [{ year: 2025, count: 1 }], undatedCount: 0, timeZone: "UTC", platformTotal: 9,
    platforms: [{ key: "playstation", count: 9 }, { key: "steam", count: 1 }],
  };
  const steam = await libraryYearsResponse(req("/api/library/game/years?status=completed&platform=steam"), "game", optimized, all);
  assert.equal(steam.status, 200);
  assert.deepEqual((await steam.json()).data, steamYears);
  assert.deepEqual(lookups, []);
  const compact = createLibraryPageReader(h.reader, { mode: "published" });
  const compactGame = await compact("game", { ...filtered, year: 2026 });
  assert.equal(compactGame.year, null);
  assert.deepEqual(compactGame.years, steamYears);
  assert.deepEqual(compactGame.page.items.map(item => item.id), ["game-0"]);
  const optimizedGame = await readLibraryFirstPageFrom(optimized, optimized, "game", { ...filtered, year: 2026 });
  assert.equal(optimizedGame.year, null);
  assert.deepEqual(optimizedGame.years, steamYears);
  assert.deepEqual(optimizedGame.page.items.map(item => item.id), ["game-0"]);

  catalogueReads = 0;
  assert.equal((await readLibraryFirstPageFrom(optimized, optimized, "game", query)).page.total, reference.total);
  assert.equal(catalogueReads, 1);
  for (const kind of ["game", "book", "movie"] as const) {
    for (const year of [undefined, 2025, 9999, "undated"] as const) {
      const filters = { ...query, ...(year === undefined ? {} : { year }) };
      assert.deepEqual(await readLibraryFirstPageFrom(optimized, optimized, kind, filters),
        await readLibraryFirstPageFrom(legacy, legacy, kind, filters));
    }
  }
  const next = { ...query, cursor: reference.nextCursor! };
  assert.deepEqual(await optimized.list("game", next), await legacy.list("game", next));
  withdraw = true;
  await assert.rejects(optimized.list("game", query), { code: "INVALID_QUERY" });
  await assert.rejects(optimized.list("game", next), { code: "INVALID_QUERY" });
  assert.ok((await optimized.list("game", query)).items.every(item => item.id !== "game-0"));
  assert.deepEqual(await optimized.getLibraryYears!("game", filtered), {
    years: [], undatedCount: 0, timeZone: "UTC", platformTotal: 8, platforms: [{ key: "playstation", count: 8 }],
  });

  await h.db.query(`UPDATE nb_v2.records SET item=item || change.fields
    FROM (VALUES
      ('game-1', '{"status":"playing","lastPlayedDate":{"start":"2027-01-02","end":null,"precision":"date"}}'::jsonb),
      ('game-2', '{"status":"playing","lastPlayedDate":null}'::jsonb),
      ('game-3', '{"status":"playing","lastPlayedDate":null,"playedDate":null}'::jsonb)
    ) AS change(id, fields) WHERE run_id=$1 AND nb_v2.records.id=change.id`, [h.lease.runId]);
  const playingYears = await libraryYearsResponse(req("/api/library/game/years?status=playing"), "game", optimized, all);
  assert.equal(playingYears.status, 200);
  const expectedPlaying = await legacy.getLibraryYears!("game", { status: "playing" });
  assert.deepEqual(expectedPlaying.years, [{ year: 2027, count: 1 }, { year: 2026, count: 1 }]);
  assert.equal(expectedPlaying.undatedCount, 1);
  assert.deepEqual((await playingYears.json()).data, expectedPlaying);
  for (const [year, id] of [[2027, "game-1"], [2026, "game-2"], ["undated", "game-3"]] as const) {
    const response = await contentListResponse(req(`/api/content/game?status=playing&year=${year}&limit=1`), "game", optimized, all);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.total, 1);
    assert.deepEqual(data.items.map((item: { id: string }) => item.id), [id]);
  }
});
