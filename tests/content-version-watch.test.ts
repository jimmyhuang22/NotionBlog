import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { watchContentVersion, type RenderedPage } from "../src/lib/content-version-watch.ts";
import { createRenderVersion } from "../src/server/public-cache/render-version.ts";
import { publicCacheHash } from "../src/server/public-cache/policy.ts";

const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
const reply = (revision: string) => Response.json({ version: 1, revision });

function fixture(t: TestContext, hidden = false) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });
  let cleanup: (() => void) | undefined;
  t.after(() => cleanup?.());
  const doc = Object.assign(new EventTarget(), { visibilityState: hidden ? "hidden" : "visible" });
  const win = new EventTarget(), network = { onLine: true };
  for (const [key, value] of Object.entries({ document: doc, window: win, navigator: network })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  let page: RenderedPage | null = { revision: a };
  let refreshes = 0;
  const calls: AbortSignal[] = [];
  let respond = async (_signal: AbortSignal) => reply(a);
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/content/version");
    assert.equal(init.cache, "no-store");
    calls.push(init.signal!);
    return respond(init.signal!);
  });
  return {
    calls, get refreshes() { return refreshes; },
    clear() { page = null; },
    commit(revision: string | null) { page = { revision }; },
    send(fn: typeof respond) { respond = fn; },
    start() {
      const watcher = watchContentVersion(() => page, () => { refreshes++; });
      cleanup = watcher.stop;
      return watcher;
    },
    async tick(ms: number) { t.mock.timers.tick(ms); await setImmediate(); },
    show(visible: boolean) {
      doc.visibilityState = visible ? "visible" : "hidden";
      doc.dispatchEvent(new Event("visibilitychange"));
    },
    emit(name: string) {
      if (name === "offline" || name === "online") network.onLine = name === "online";
      win.dispatchEvent(new Event(name));
    },
  };
}

test("only committed content confirms the first mismatch, even after an offline first read", async t => {
  const f = fixture(t);
  f.send(async () => { throw Error("offline"); });
  f.start(); await f.tick(0);
  f.send(async () => reply(b));
  await f.tick(59_999); assert.equal(f.calls.length, 1);
  await f.tick(1); assert.equal(f.refreshes, 1);
  await f.tick(30_000); assert.equal(f.refreshes, 2);
  f.commit(b); f.emit("keydown");
  await f.tick(60_000); assert.equal(f.refreshes, 2);
  f.send(async () => reply(c));
  await f.tick(30_000); assert.equal(f.refreshes, 3);
});

test("unchanged stale page does not loop and a later publication can recover", async t => {
  const f = fixture(t);
  f.send(async () => reply(b));
  f.start(); await f.tick(0);
  assert.equal(f.refreshes, 1);
  for (let i = 0; i < 10; i++) { f.emit("keydown"); await f.tick(30_000); }
  assert.equal(f.refreshes, 3);
  f.send(async () => reply(c));
  await f.tick(30_000); assert.equal(f.refreshes, 4);
});

test("active, idle and long idle intervals, coalesced return, stop on 404", async t => {
  const f = fixture(t, true);
  f.start(); await f.tick(600_000);
  assert.equal(f.calls.length, 0);
  f.show(true); f.emit("online"); f.emit("pageshow"); f.emit("scroll");
  await f.tick(200); assert.equal(f.calls.length, 1);
  for (let i = 0; i < 4; i++) await f.tick(30_000);
  assert.equal(f.calls.length, 5);
  await f.tick(119_999); assert.equal(f.calls.length, 5);
  await f.tick(1);
  for (let i = 0; i < 3; i++) await f.tick(120_000);
  assert.equal(f.calls.length, 9);
  await f.tick(299_999); assert.equal(f.calls.length, 9);
  await f.tick(1); assert.equal(f.calls.length, 10);
  f.emit("pointerdown"); f.emit("keydown"); f.emit("scroll");
  await f.tick(200); assert.equal(f.calls.length, 11);
  f.send(async () => new Response(null, { status: 404 }));
  await f.tick(30_000);
  f.show(false); f.show(true); f.emit("online"); await f.tick(600_000);
  assert.equal(f.calls.length, 12);
});

test("hiding, going offline and unmounting cancel work and ignore late results", async t => {
  const f = fixture(t);
  let resolve!: (response: Response) => void;
  f.send(() => new Promise(done => { resolve = done; }));
  const { stop } = f.start();
  f.show(false); assert.ok(f.calls[0].aborted);
  resolve(reply(b)); await f.tick(120_000);
  assert.equal(f.calls.length, 1);
  f.show(true); await f.tick(200);
  f.emit("offline"); assert.ok(f.calls[1].aborted);
  resolve(reply(b)); await f.tick(120_000);
  assert.equal(f.calls.length, 2);
  f.emit("online"); f.show(true); await f.tick(200);
  stop(); assert.ok(f.calls[2].aborted);
  resolve(reply(b)); await f.tick(600_000);
  assert.equal(f.refreshes, 0); assert.equal(f.calls.length, 3);
});

test("body deadline, invalid digest, 503 and recovery back off then return to active polling", async t => {
  const f = fixture(t);
  f.send(async signal => Object.assign(new Response(), {
    json: () => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
  }));
  f.start(); await f.tick(0);
  f.emit("online"); await f.tick(8000);
  assert.ok(f.calls[0].aborted);
  f.send(async () => reply("invalid")); await f.tick(60_000);
  f.send(async () => new Response(null, { status: 503 })); await f.tick(120_000);
  await f.tick(240_000); assert.equal(f.calls.length, 4);
  await f.tick(299_999); assert.equal(f.calls.length, 4);
  f.send(async () => reply(a)); await f.tick(1);
  f.emit("scroll"); await f.tick(200);
  await f.tick(30_000);
  assert.equal(f.refreshes, 0); assert.equal(f.calls.length, 7);
});

test("a late answer cannot refresh another page and an unknown revision is never silently accepted", async t => {
  const f = fixture(t);
  f.send(async () => reply(b));
  f.start(); f.commit(c); await f.tick(0);
  assert.equal(f.refreshes, 0);
  f.commit(null); await f.tick(30_000); assert.equal(f.refreshes, 1);
});

test("page reports only an accepted projection digest, mixed renders stay unconfirmed", () => {
  const page = createRenderVersion();
  assert.equal(page.revision(null), null);
  assert.equal(page.revision(a), a);
  page.observe("published:1");
  assert.equal(page.revision(b), publicCacheHash("published:1"));
  page.observe("published:2");
  assert.equal(page.revision(b), null);
  assert.equal(createRenderVersion().revision(c), c);
});

test("alternating stale responses cannot continually renew the retry budget", async t => {
  const f = fixture(t);
  let i = 0;
  f.send(async () => reply([b, a, c][i++ % 3]));
  f.start(); await f.tick(0);
  for (let n = 0; n < 30; n++) { f.emit("keydown"); await f.tick(30_000); }
  assert.equal(f.refreshes, 6);
});

test("a suspended marker cannot reset the refresh limit or restart a disabled watcher", async t => {
  const f = fixture(t);
  f.send(async () => reply(b));
  const watcher = f.start(); await f.tick(0);
  for (let n = 0; n < 5; n++) {
    f.clear(); watcher.pageChanged(); await f.tick(90_000);
    f.commit(a); watcher.pageChanged(); await f.tick(200);
  }
  assert.equal(f.refreshes, 3);
  f.send(async () => new Response(null, { status: 404 }));
  await f.tick(30_000);
  const calls = f.calls.length;
  watcher.pageChanged(); await f.tick(60_000);
  assert.equal(f.calls.length, calls);
});
