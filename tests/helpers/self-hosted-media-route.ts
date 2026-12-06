import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, mkdtemp, realpath, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import sharp from "sharp";
import { fixtureItems } from "../../fixtures/content.ts";
import { WEBSITE_SCHEMA_DIGEST } from "../../contracts/website-sync.ts";
import { configDigest, mediaIdentity } from "../../src/server/database/website-validation.ts";
import { createWebsiteWriter } from "../../src/server/database/website-writer.ts";
import { createWebsiteMediaSourceWriter } from "../../src/server/database/website-media-sources.ts";
import { readThumbnail } from "../../src/server/database/thumbnail-index.ts";
import { buildDisplayBundle } from "../../scripts/self-hosted-media/bundle.ts";
import type { SqlExecutor } from "../../src/server/database/sql.ts";
import { installMediaRouteCheckout } from "./media-route-pool.ts";
const require = createRequire(import.meta.url);
const context = require("../../scripts/self-hosted/context.cjs");
const profile = require("../../scripts/self-hosted/profile.cjs");
const publishedDisk = process.argv.includes("--published-private-disk");
const root = await realpath(await mkdtemp(join(tmpdir(), "self-hosted-http-")));
const database = await PGlite.create(), originalQuery = Pool.prototype.query, clientFetch = globalThis.fetch;
let server: ReturnType<typeof createServer> | undefined, undo: (() => void) | undefined, queries = 0, remoteCalls = 0;
try {
  await database.exec("CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE ROLE nb_website_reader LOGIN INHERIT;");
  for (const file of ["database/website-migrations/001_website.sql", "database/website-media-migrations/001_website_media_sources.sql", "supabase/migrations/20261011123536_media_thumbnails.sql"])
    await database.exec(await readFile(new URL("../../" + file, import.meta.url), "utf8"));
  await database.exec("GRANT nb_reader TO nb_website_reader");
  await database.query("UPDATE nb_v2.state SET schema_digest=$1", [WEBSITE_SCHEMA_DIGEST]);
  const reader: SqlExecutor = { query: <T>(text: string, values?: unknown[]) => database.transaction(async tx => {
    await tx.exec("SET LOCAL ROLE nb_website_reader"); return tx.query<T>(text, values);
  }) };
  const input = await sharp({ create: { width: 1000, height: 700, channels: 4, background: { r: 10, g: 140, b: 80, alpha: 0.4 } } }).png().toBuffer();
  const hash = createHash("sha256").update(input).digest("hex"), item = structuredClone(fixtureItems.status[0]);
  item.href = "/status#" + item.id;
  const media = { assetId: mediaIdentity(item.id, "cover", hash), ownerPageId: item.id, sha256: hash, objectKey: "sha256/" + hash, mime: "image/png" as const, byteSize: input.length, width: 1000, height: 700 };
  item.cover = { id: media.assetId, src: "/media/v2/" + media.assetId, alt: "Fictional display", width: 1000, height: 700 };
  const sources = [{ key: "fixture", kind: "status", mode: "all", dataSourceId: "fictional-display-source", databaseParentId: null, pageId: null }];
  const digest = configDigest({ sources, permits: [] });
  await database.query("SELECT nb_v2_api.configure_policy($1,600,$2::jsonb,'[]')", [digest, JSON.stringify(sources)]);
  const writer = createWebsiteWriter(database), lease = await writer.begin(randomUUID(), digest);
  await writer.stage(lease, [{ detail: { item, document: { blocks: [], toc: [], completeness: "complete" } }, evidence: { sourceKey: "fixture", dataSourceId: "fictional-display-source", databaseParentId: null, courseId: null, parentId: null, ordinal: 0 } }], [media]);
  await createWebsiteMediaSourceWriter(database).stage(lease, [{ assetId: media.assetId, ownerPageId: item.id, sha256: hash, locator: { kind: "cover" }, delivery: "notion", sourceFingerprint: "a".repeat(64) }]);
  await writer.promote(lease, { records: 1, media: 1, complete: true });
  const qualified = await readThumbnail(reader, "v2", media.assetId, 400); assert(qualified); assert.equal(qualified.thumbnail, null);
  const displayRoot = join(root, "display"), manifest = await buildDisplayBundle(displayRoot, lease.runId, [{ source: qualified, bytes: input }]);
  const asset = manifest.assets[0], diskRoot = join(root, "private-disk");
  if (publishedDisk) {
    await mkdir(diskRoot, { mode: 0o700 });
    for (const { sha256 } of [asset.base, ...Object.values(asset.variants)])
      await writeFile(join(diskRoot, sha256), await readFile(join(displayRoot, "objects", sha256 + ".webp")), { mode: 0o600 });
  }
  const filename = join(root, "reader.json");
  const environment = {
    DATABASE_READER_URL: "postgresql://nb_website_reader:fixture@localhost/display",
    DATABASE_CA_CERT: "-----BEGIN CERTIFICATE-----\nfixture-only\n-----END CERTIFICATE-----\n",
    ...(publishedDisk ? {
      SITE_URL: "https://example.invalid", DATABASE_PUBLICATION_MODE: "published", DATABASE_READ_PROJECTION: "scoped",
      MEDIA_DELIVERY_MODE: "display-only", STORAGE_PROVIDER: "private-disk", THUMBNAIL_STORAGE_PROVIDER: "private-disk", PRIVATE_MEDIA_ROOT: diskRoot,
    } : { SITE_URL: "http://localhost:3100", SELF_HOSTED_MEDIA_MODE: "display-only", SELF_HOSTED_MEDIA_ROOT: displayRoot }),
  };
  await writeFile(filename, JSON.stringify({ version: 1, environment, ...(publishedDisk ? { deployment: "public-website" } : {}) }), { mode: 0o600 });
  context.install("runtime", process.cwd(), profile.readProfile(filename, !publishedDisk));
  Pool.prototype.query = (async function (this: Pool, text: string, values?: unknown[]) {
    queries++; const ssl = this.options.ssl;
    assert(ssl && typeof ssl === "object" && ssl.rejectUnauthorized === true);
    if (publishedDisk && text === "SELECT nb_display_api.read_media($1,$2,$3) AS result") {
      assert.equal(values?.[1], "published");
      // The published display RPC is private. Model its return value using the
      // fixture's stored descriptor and a fresh real deny/owner check in PGlite.
      const eligible = await readThumbnail(reader, "v2", String(values?.[0]), 400);
      return { rows: [{ result: eligible ? { runId: eligible.runId, revision: "1", asset } : null }] };
    }
    return reader.query(text, values);
  }) as typeof Pool.prototype.query;
  undo = installMediaRouteCheckout();
  globalThis.fetch = async () => { remoteCalls++; throw Error("Unexpected original/object transport"); };
  const { GET } = await import("../../src/app/media/v2/[assetId]/route.ts");
  if (!publishedDisk) {
    const { getDatabaseRuntime } = await import("../../src/server/database/runtime.ts");
    const page = await getDatabaseRuntime().repository.list("status", { limit: 1 });
    assert.deepEqual(page.items[0].cover?.delivery, { mode: "display-only", maxWidth: 1000, maxHeight: 700 });
  }
  server = createServer((request, response) => {
    void (async () => {
      const headers = new Headers();
      const condition = request.headers["if-none-match"];
      if (condition) headers.set("if-none-match", condition);
      const url = new URL(request.url!, "http://localhost");
      const result = await GET(new Request(url, { headers }), { params: Promise.resolve({ assetId: url.pathname.split("/").at(-1)! }) });
      response.writeHead(result.status, Object.fromEntries(result.headers)); response.end(Buffer.from(await result.arrayBuffer()));
    })().catch(() => { response.writeHead(500).end(); });
  });
  await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert(address && typeof address !== "string"); const base = "http://127.0.0.1:" + address.port + "/media/v2/" + media.assetId;
  const etags = new Map<string, string>();
  for (const query of ["", "?thumbnail=400", "?thumbnail=800", "?thumbnail=1600", "?thumbnail=1920"]) {
    const response = await clientFetch(base + query); assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer()), meta = await sharp(bytes).metadata();
    assert(meta.width! <= 1000); assert.equal(meta.hasAlpha, true);
    const etag = `"dm1-${createHash("sha256").update(bytes).digest("hex")}"`;
    etags.set(query, etag);
    assert.equal(response.headers.get("etag"), etag);
    const unchanged = await clientFetch(base + query, { headers: { "If-None-Match": etag } });
    assert.equal(unchanged.status, 304);
    assert.equal(unchanged.headers.get("etag"), etag);
    assert.equal(unchanged.headers.get("content-length"), null);
    assert.equal((await unchanged.arrayBuffer()).byteLength, 0);
    for (const result of [response, unchanged]) {
      assert.equal(result.headers.get("cache-control"), "private, max-age=86400, must-revalidate");
      assert.equal(result.headers.get("cdn-cache-control"), "no-store");
      assert.equal(result.headers.get("vercel-cdn-cache-control"), "no-store");
      assert.equal(result.headers.get("referrer-policy"), "no-referrer");
      assert.equal(result.headers.get("x-content-type-options"), "nosniff");
      assert.equal(result.headers.get("x-robots-tag"), "noindex, nofollow");
    }
  }
  const getWithOldTag = (url: string) => clientFetch(url, { headers: { "If-None-Match": etags.get("")! } });
  const otherSize = await getWithOldTag(base + "?thumbnail=400");
  assert.equal(otherSize.status, 200);
  assert.equal(otherSize.headers.get("etag"), etags.get("?thumbnail=400"));
  await otherSize.arrayBuffer();
  const checkUncacheable = async (url: string, status: number) => {
    const response = await getWithOldTag(url);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("etag"), null);
    await response.arrayBuffer();
  };
  await checkUncacheable(base + "?thumbnail=400&thumbnail=800", 400);
  await checkUncacheable(base.replace(media.assetId, "a1." + "f".repeat(64)), 404);
  const object = publishedDisk ? join(diskRoot, asset.base.sha256) : join(displayRoot, "objects", asset.base.sha256 + ".webp");
  const saved = await readFile(object);
  await writeFile(object, Buffer.alloc(saved.length)); await checkUncacheable(base, 503); await writeFile(object, saved);
  await database.query("SELECT nb_v2_api.set_denied($1,true)", [item.id]);
  await checkUncacheable(base, 404); assert.equal(remoteCalls, 0);
  await assert.rejects(reader.query("SELECT * FROM nb_v2.records"), /permission denied/);
  console.log(JSON.stringify({ status: "ACTUAL_MEDIA_ROUTE_PGLITE_HTTP_PASS", derivedHTTP: 5, conditionalHTTP: 5, invalidQuery: 400, badBytes: 503, deniedOwner: 404, remoteCalls, sqlQueries: queries, tlsConfigurationVerified: true, nativeTLSHandshakeTested: false, originalFileUploaded: false }));
} finally {
  server?.closeAllConnections(); if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  undo?.(); Pool.prototype.query = originalQuery; globalThis.fetch = clientFetch;
  if (context.isSelfHostedRuntime()) await context.closeSelfHostedPools();
  await database.close(); await rm(root, { recursive: true, force: true });
}
