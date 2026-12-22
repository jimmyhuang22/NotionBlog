"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { watchContentVersion, type RenderedPage } from "../lib/content-version-watch";
import { forgetPagedLists } from "./use-paged-list";

const ReportPage = createContext<(page: RenderedPage | null) => void>(() => {});

/** Only a committed page can confirm the server revision, including on back/forward navigation. */
export function PageRevision({ revision }: RenderedPage) {
  const report = useContext(ReportPage);
  useLayoutEffect(() => {
    report({ revision });
    return () => report(null);
  }, [report, revision]);
  return null;
}

export function PublicCacheWatch({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [page, setPage] = useState<RenderedPage | null>(null);
  const current = useRef(page);
  const navigation = useRef(router);
  const watcher = useRef<ReturnType<typeof watchContentVersion> | null>(null);
  useLayoutEffect(() => { navigation.current = router; }, [router]);
  useLayoutEffect(() => {
    current.current = page;
    watcher.current?.pageChanged();
  }, [page]);
  useEffect(() => {
    if (document.documentElement.dataset.publicCache !== "tagged-v1") return;
    watcher.current = watchContentVersion(() => current.current, () => {
      forgetPagedLists();
      navigation.current.refresh();
    });
    return () => {
      watcher.current?.stop();
      watcher.current = null;
    };
  }, []);
  return <ReportPage.Provider value={setPage}>{children}</ReportPage.Provider>;
}
