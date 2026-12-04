import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const eslint = new ESLint({ cwd: fileURLToPath(new URL("../", import.meta.url)) });

test("frontend pages and components cannot statically import provider internals", async () => {
  for (const [filePath, source] of [
    ["src/app/library/games/page.tsx", 'import "@/server/database/runtime";'],
    ["src/components/provider-probe.tsx", 'export { adapter } from "../../adapters/mock-repository.ts";'],
    ["src/components/provider-probe.ts", 'import type { Client } from "@notionhq/client";'],
    ["src/app/works/page.tsx", 'import "@/server/social/runtime";'],
    ["src/components/provider-probe.ts", 'import pg from "pg";'],
  ]) {
    const [result] = await eslint.lintText(source, { filePath });
    assert.deepEqual(result.messages.filter(message => message.severity === 2).map(message => message.ruleId), [
      "no-restricted-imports",
    ], filePath);
  }
});

test("public contracts, content entry points, and server route handlers keep their existing access", async () => {
  const [page] = await eslint.lintText(
    'import type { Game } from "../../../contracts/content.ts"; import { contentRepository } from "@/lib/content";',
    { filePath: "src/app/library/games/page.tsx" },
  );
  assert.equal(page.errorCount, 0);
  assert.equal(await eslint.isPathIgnored("src/app/api/content/route.ts"), true);
});
