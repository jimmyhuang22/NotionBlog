/** Only first-party direct video links, with intentional part and playback offsets retained. */
export function readBilibiliVideoLink(value: string): { id: string; href: string } | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || !["www.bilibili.com", "bilibili.com", "m.bilibili.com"].includes(url.hostname) ||
      url.port || url.username || url.password) return null;
  const id = /^\/video\/(BV[0-9A-Za-z]{10})\/?$/u.exec(url.pathname)?.[1];
  if (!id) return null;
  const canonical = new URL(`https://www.bilibili.com/video/${id}/`);
  for (const key of ["p", "t"]) {
    const selected = url.searchParams.get(key);
    if (selected !== null && /^\d{1,8}$/u.test(selected) && (key !== "p" || Number(selected) > 0)) {
      canonical.searchParams.set(key, selected);
    }
  }
  return { id, href: canonical.href };
}
