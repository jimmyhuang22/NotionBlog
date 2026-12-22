import { versionedPage } from "@/lib/versioned-page";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { SearchForm } from "@/components/search-form";
import { SearchKindTabs } from "@/components/search-kind-tabs";
import { SearchResults } from "@/components/search-results";
import { SearchRetry } from "@/components/search-recovery";
import { SearchStart } from "@/components/search-start";
import { contentRepository } from "@/lib/content";
import { MAX_QUERY, readQuery, searchKinds } from "@/lib/search";
import { getSiteConfig } from "@/lib/site";
import { isEnabledContentKind } from "../../../config/features.ts";
import { ContentServiceError } from "../../../contracts/repository.ts";
import { limitSearch } from "@/server/search-rate-limit";
import type { SearchPage as SearchPageResult } from "../../../contracts/website.ts";

export const dynamic = "force-dynamic";
// Result pages are views of other pages, not content of their own.
export const metadata: Metadata = { title: "搜索", robots: { index: false, follow: false } };

const PAGE_SIZE = 12;

type Props = { searchParams: Promise<{ q?: string | string[]; kind?: string | string[] }> };

async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const typed = typeof params.q === "string" ? params.q.trim() : "";
  const query = readQuery(params.q);
  // Only sections that are switched on can be searched or offered as a filter.
  const sections = searchKinds.filter(([value]) => isEnabledContentKind(value));
  const enabledKinds = sections.map(([value]) => value);
  const kind = sections.find(([value]) => value === params.kind)?.[0] ?? null;
  const timeZone = getSiteConfig().timeZone;

  let results: SearchPageResult | null = null;
  let problem: "busy" | "failed" | null = null;
  if (query) {
    try {
      // Same per-client and per-instance limits as /api/search; a refusal shows the "busy" retry.
      results = await limitSearch(await headers(), () => contentRepository.search({ q: query, limit: PAGE_SIZE, ...(kind ? { kinds: [kind] } : {}) }));
    } catch (error) {
      // The form stays usable when the content service is slow or down.
      problem = error instanceof ContentServiceError && error.code === "RATE_LIMITED" ? "busy" : "failed";
    }
  }

  return (
    <div className="wrap search">
      <header className="page-head"><h1>搜索</h1></header>
      <SearchForm key={`${typed.slice(0, MAX_QUERY)}:${kind ?? "all"}`} initialQuery={typed} kind={kind} />
      {query && results && !problem ? (
        <SearchKindTabs
          query={query}
          kind={kind}
          total={results.total ?? results.items.length}
          kindCounts={results.kindCounts}
          enabledKinds={enabledKinds}
        />
      ) : null}
      <div className="search__body">
        {!typed ? <SearchStart />
          : !query ? <div className="state"><p>这个关键词太长，或者包含无法搜索的字符。缩短一些再试。</p></div>
          : problem ? <SearchRetry key={`${query}:${kind ?? "all"}`} busy={problem === "busy"} />
          : results ? <SearchResults key={`${query}:${kind ?? "all"}`} initial={results} query={query} kind={kind} pageSize={PAGE_SIZE} timeZone={timeZone} />
          : null}
      </div>
    </div>
  );
}

export default versionedPage(SearchPage);
