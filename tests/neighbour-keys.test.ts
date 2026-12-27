import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "next/dist/build/swc/index.js";

test("arrow navigation pauses for the contact card and native dialogs and resumes on close", () => {
  const path = "src/components/neighbour-keys.tsx";
  const output = transformSync(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    filename: path, swcrc: false, configFile: false, module: { type: "commonjs" },
    jsc: { parser: { syntax: "typescript", tsx: true }, target: "es2022" },
  });
  const module = { exports: {} as { NeighbourKeys: () => void } };
  let open = ".contact__card";
  const clicks: string[] = [];
  let onKey!: (event: { key: string; preventDefault: () => void }) => void;
  runInNewContext(output.code, {
    module, exports: module.exports, Element: class {},
    require: (name: string) => {
      assert.equal(name, "react");
      return { useEffect: (effect: () => void) => effect() };
    },
    window: {
      addEventListener(name: string, handler: typeof onKey) {
        assert.equal(name, "keydown");
        onKey = handler;
      },
    },
    document: {
      querySelector: (selector: string) => selector.split(/,\s*/u).includes(open) ? {} : null,
      querySelectorAll: (selector: string) => [{
        getClientRects: () => [{}],
        click: () => clicks.push(selector.split(",")[0]),
      }],
    },
  }, { timeout: 1000 });
  module.exports.NeighbourKeys();

  function arrows() {
    for (const key of ["ArrowLeft", "ArrowRight"]) onKey({ key, preventDefault() {} });
    return clicks.splice(0);
  }

  assert.deepEqual(arrows(), []);
  open = "";
  assert.deepEqual(arrows(), [".work__edge--prev", ".work__edge--next"]);
  open = "dialog[open]";
  assert.deepEqual(arrows(), []);
});
