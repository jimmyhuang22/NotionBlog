import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { readApi, readProblem } from "../src/lib/read-api.ts";

for (const stage of ["headers", "body"]) {
  for (const action of ["timeout", "cancel"]) {
    test(`${action} while waiting for ${stage} leaves the next read usable`, async t => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      const caller = new AbortController();
      let notify!: (signal: AbortSignal) => void;
      const started = new Promise<AbortSignal>(resolve => { notify = resolve; });
      let attempts = 0;
      t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
        attempts++;
        if (attempts > 1) return Response.json({ data: "ok" });
        const signal = init.signal!;
        const stall = () => new Promise<never>((_, reject) => {
          notify(signal);
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        });
        if (stage === "headers") return stall();
        t.mock.timers.tick(6000);
        return { ok: true, status: 200, json: stall };
      });
      const pending = readApi("/api/search", { signal: caller.signal });
      const signal = await started;
      t.mock.timers.tick(stage === "headers" ? 8000 : 2000);
      assert.equal(signal.aborted, false);
      if (action === "timeout") {
        t.mock.timers.tick(6999);
        assert.equal(signal.aborted, false);
        t.mock.timers.tick(1);
        await assert.rejects(pending, { name: "TimeoutError" });
        assert.equal(caller.signal.aborted, false);
      } else {
        caller.abort();
        await assert.rejects(pending, { name: "AbortError" });
      }
      assert.equal(signal.aborted, true);
      assert.equal(getEventListeners(caller.signal, "abort").length, 0);
      t.mock.timers.tick(30_000);
      assert.equal(attempts, 1);
      assert.equal((await readApi("/api/search")).data, "ok");
      assert.equal(attempts, 2);
    });
  }
}

test("skip cancelled calls and clean up settled reads without changing error handling", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const caller = new AbortController();
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    signals.push(init.signal!);
    if (signals.length === 1) return Response.json({ error: { code: "RATE_LIMITED" } }, { status: 429 });
    if (signals.length === 2) return new Response("invalid", { status: 404 });
    throw new TypeError("offline");
  });
  await assert.rejects(readApi("/api/search", { signal: AbortSignal.abort() }), { name: "AbortError" });
  assert.equal(signals.length, 0);
  const read = () => readApi("/api/search", { signal: caller.signal });
  assert.equal(readProblem((await read()).code), "busy");
  assert.deepEqual(await read(), { data: null, code: null, status: 404 });
  await assert.rejects(read(), /offline/);
  assert.equal(getEventListeners(caller.signal, "abort").length, 0);
  caller.abort();
  t.mock.timers.tick(30_000);
  assert.ok(signals.every(signal => !signal.aborted));
});
