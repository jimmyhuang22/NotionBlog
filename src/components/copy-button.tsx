"use client";

import { useEffect, useRef, useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  // One timer at a time: a second copy restarts the wait, so the first one cannot clear the second's "已复制" early.
  const reset = useRef(0);
  // Only the latest copy may speak: an earlier one that answers late is ignored, as is any that answers after leaving.
  const latest = useRef(0);
  useEffect(() => () => {
    latest.current++;
    window.clearTimeout(reset.current);
  }, []);
  function idleAfter(ms: number) {
    window.clearTimeout(reset.current);
    reset.current = window.setTimeout(() => setState("idle"), ms);
  }
  async function copy() {
    const turn = ++latest.current;
    // The previous word gives way only when this copy is slow, so quick clicks do not flicker.
    idleAfter(200);
    let result: "done" | "failed" = "done";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      result = "failed";
    }
    if (turn !== latest.current) return;
    setState(result);
    idleAfter(1800);
  }
  return (
    <button type="button" className="code__copy" data-state={state} onClick={copy}>
      {/* A tick draws itself beside the word when the copy went through. */}
      {state === "done" ? <svg className="code__tick" aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M2 6.5 5 9.5 10 3" pathLength={1} /></svg> : null}
      <span aria-live="polite">{state === "done" ? "已复制" : state === "failed" ? "复制失败" : "复制"}</span>
    </button>
  );
}
