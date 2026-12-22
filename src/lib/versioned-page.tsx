import { Suspense, type ReactNode } from "react";
import { PageRevision } from "../components/public-cache-watch";
import { publicCacheEnabled, publicCacheHash } from "../server/public-cache/policy";
import { renderVersion } from "../server/public-cache/render-version";
import { readStamp } from "../server/public-cache/runtime";

/** Keep the marker in the page payload. Layouts can survive navigation to a different cached page. */
export function versionedPage<Props = object>(Page: (props: Props) => Promise<ReactNode>) {
  return async function VersionedPage(props: Props) {
    if (!publicCacheEnabled()) return Page(props);
    const version = renderVersion();
    // Some pages read live data or stream their first projection inside Suspense.
    // Start their fallback stamp before the page, never after a slow content read.
    const start = readStamp().then(value => publicCacheHash(value.stamp), () => null);
    const content = await Page(props);
    async function Marker() {
      return <PageRevision revision={version.revision(await start)} />;
    }
    return <><Suspense fallback={null}><Marker /></Suspense>{content}</>;
  };
}
