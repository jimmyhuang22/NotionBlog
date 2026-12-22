export type RenderedPage = { revision: string | null };
const ACTIVE = 30_000;
const MAX_DELAY = 300_000;
const TIMEOUT = 8_000;

/** A single timer and request for the visible page. Refresh is a request, not a receipt. */
export function watchContentVersion(page: () => RenderedPage | null, refresh: () => void) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  let lastActivity = Date.now();
  let lastCheck = -Infinity;
  let failures = 0;
  // Remember more than one target: stale CDN replies may alternate between revisions.
  const attempts = new Map<string, number>();
  let from: string | null | undefined;
  let retryAt = 0;
  let lastSuccess = -Infinity;

  const available = () => !stopped && page() !== null && document.visibilityState === "visible" && navigator.onLine !== false;
  const interval = () => {
    const idle = Date.now() - lastActivity;
    return idle >= 600_000 ? MAX_DELAY : idle >= 120_000 ? 120_000 : ACTIVE;
  };

  function schedule(delay: number) {
    clearTimeout(timer);
    if (available()) timer = setTimeout(check, delay);
  }

  async function check() {
    if (!available() || request) return;
    const rendered = page();
    if (!rendered) return;
    lastCheck = Date.now();
    const control = new AbortController();
    request = control;
    const timeout = setTimeout(() => control.abort(), TIMEOUT);
    try {
      const response = await fetch("/api/content/version", { cache: "no-store", signal: control.signal });
      if (request !== control || !available()) return;
      if (response.status === 404) { stop(); return; }
      if (!response.ok) throw new Error("Version unavailable");
      const body = await response.json();
      control.signal.throwIfAborted();
      if (request !== control || !available() || rendered !== page()) return;
      if (body?.version !== 1 || typeof body.revision !== "string" || !/^[a-f0-9]{64}$/.test(body.revision))
        throw new Error("Invalid version");
      failures = 0;
      lastSuccess = Date.now();
      if (rendered.revision === body.revision) {
        if (from !== rendered.revision) {
          attempts.clear();
          retryAt = 0;
          from = undefined;
        }
      } else {
        const count = attempts.get(body.revision) ?? 0;
        if (count < 3 && Date.now() >= retryAt) {
          if (!count && attempts.size >= 8) attempts.delete(attempts.keys().next().value!);
          attempts.set(body.revision, count + 1);
          from = rendered.revision;
          retryAt = Date.now() + ACTIVE * (count + 1);
          refresh();
        }
      }
    } catch {
      if (request === control) failures = Math.min(4, failures + 1);
    } finally {
      clearTimeout(timeout);
      if (request === control) {
        request = undefined;
        const delay = failures ? Math.min(MAX_DELAY, ACTIVE * 2 ** failures) : ACTIVE;
        schedule(Math.max(interval(), delay));
      }
    }
  }

  function pause() {
    clearTimeout(timer);
    const pending = request;
    request = undefined;
    pending?.abort();
  }
  function resume() {
    if (!available()) { pause(); return; }
    lastActivity = Date.now();
    if (!request) {
      const elapsed = Date.now() - lastSuccess;
      // A pageshow or second wake signal can follow an already completed check.
      schedule(elapsed < 1000 ? ACTIVE - elapsed : Math.max(200, lastCheck + 1000 - Date.now()));
    }
  }
  function activity() {
    const idle = interval() > ACTIVE;
    lastActivity = Date.now();
    if (idle && available() && !request) schedule(200);
  }

  const signs = ["pointerdown", "keydown", "scroll"] as const;
  function stop() {
    if (stopped) return;
    stopped = true;
    pause();
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("online", resume);
    window.removeEventListener("offline", pause);
    window.removeEventListener("pageshow", resume);
    for (const event of signs) window.removeEventListener(event, activity, true);
  }
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
  window.addEventListener("offline", pause);
  window.addEventListener("pageshow", resume);
  for (const event of signs) window.addEventListener(event, activity, { capture: true, passive: true });
  void check();
  return {
    stop,
    pageChanged() {
      // A streamed marker can disappear during a refresh. Keep retry history
      // in the persistent watcher, but never apply an answer to another page.
      pause();
      if (available()) resume();
    },
  };
}
