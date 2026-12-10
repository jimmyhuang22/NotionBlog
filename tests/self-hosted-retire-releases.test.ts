import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("self-hosted release retirement protects accepted and referenced versions", () => {
  const result = spawnSync("python3", ["-B", "tests/test_retire_releases.py"], {
    encoding: "utf8",
    timeout: 60_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
});
