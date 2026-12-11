"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { searchHref } from "../lib/search.ts";
import { clearRecentQueries, readRecentQueries } from "./search-history";

/** Quiet local recent-search row on the /search empty state; renders nothing when no history exists. */
export function SearchRecentChips() {
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    setRecent(readRecentQueries());
  }, []);

  if (!recent.length) return null;
  return (
    <section className="search-start__recent" aria-labelledby="search-start-recent-queries">
      <div className="search-start__head">
        <h2 id="search-start-recent-queries" className="search-start__title">最近搜索</h2>
        <button
          type="button"
          className="search-start__clear"
          onClick={() => {
            clearRecentQueries();
            setRecent([]);
          }}
        >
          清空
        </button>
      </div>
      <div className="search-start__chips">
        {recent.map(query => (
          <Link key={query} className="search-start__chip" href={searchHref(query, null)} prefetch={false}>
            {query}
          </Link>
        ))}
      </div>
    </section>
  );
}
