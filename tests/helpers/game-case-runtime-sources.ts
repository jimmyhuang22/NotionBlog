import assert from "node:assert/strict";
import { checkCaptureReleaseCompatibility } from "../../scripts/website-sync/capture-release-compatibility.ts";

// Current mapper and worker bytes still fail historical capture compatibility. These are test pins only.
// The block mapper also exports the existing public block identity for status video media.
export const gameCaseRuntime: Readonly<Record<string, string>> = {
  "scripts/website-sync/worker.ts": "eaba75fa41d6799ca627ffcc58c47336209963bb7a362dc51c975da95bafbfbf",
  "src/server/notion/blocks.ts": "e73ccd6e5ee623412a3efdf7cb4e9a6cacec425275dae71f73ee45de5e96bfe0",
  "src/server/notion/website-repository.ts": "6475972a0290daac27073e011824dc7305dbaa0e4aa42e128e4e4dffe5bde147",
};
export function laterGameCaseRuntime(path: string, current: string, prior: string,
  producer: Parameters<typeof checkCaptureReleaseCompatibility>[0], consumer: Parameters<typeof checkCaptureReleaseCompatibility>[1]): boolean {
  if (!gameCaseRuntime[path] || current === prior) return false;
  assert.equal(current, gameCaseRuntime[path], path);
  const changed = structuredClone(consumer);
  changed.files.find(file => file.path === path)!.sha256 = current;
  assert.throws(() => checkCaptureReleaseCompatibility(producer, changed), { code: "RELEASE_INVALID" });
  return true;
}
