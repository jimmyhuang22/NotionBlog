"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ContentKind } from "../../contracts/content.ts";
import { kindLabels, positiveSearchKinds, searchHref } from "../lib/search.ts";
import { LinkPending } from "./link-pending";
import { readRememberedKindCounts, rememberAllKindCounts, type RememberedKindCounts } from "./search-history";

/**
 * Quiet underline kind tabs on /search (极简 v2, 2026-12-11):
 * shows ONLY positive-count sections (never zero-hit dead tabs). Remembers the all-site counts for the
 * current query in sessionStorage so clicking between kind tabs stays steady without extra backend calls.
 */
export function SearchKindTabs({
  query,
  kind,
  total,
  kindCounts,
  enabledKinds,
}: {
  query: string;
  kind: ContentKind | null;
  total: number | null;
  kindCounts?: Partial<Record<ContentKind, number>>;
  enabledKinds: ContentKind[];
}) {
  const [remembered, setRemembered] = useState<RememberedKindCounts | null>(null);

  useEffect(() => {
    if (kind === null && kindCounts && typeof total === "number") {
      rememberAllKindCounts(query, total, kindCounts);
      setRemembered({ query, total, kindCounts });
    } else {
      setRemembered(readRememberedKindCounts(query));
    }
  }, [query, kind, total, kindCounts]);

  const effective = kind === null
    ? (kindCounts && typeof total === "number" ? { total, kindCounts } : null)
    : (remembered?.query === query ? remembered : null);

  const positive = effective ? positiveSearchKinds(effective.kindCounts, enabledKinds) : [];

  // All-site view with 0 or 1 matching section needs no filter bar at all.
  if (kind === null) {
    if (positive.length < 2) return null;
    return (
      <nav className="search__tabs" aria-label="按栏目筛选">
        <Link className="search__tab" href={searchHref(query, null)} aria-current="true" prefetch={false}>
          全部<small>{effective!.total}</small><LinkPending />
        </Link>
        {positive.map(entry => (
          <Link key={entry.kind} className="search__tab" href={searchHref(query, entry.kind)} prefetch={false}>
            {entry.label}<small>{entry.count}</small><LinkPending />
          </Link>
        ))}
      </nav>
    );
  }

  // Narrowed view: reuse remembered all-site tabs when available; otherwise show clean "全部" + current kind.
  const rows = positive.length > 0 && positive.some(entry => entry.kind === kind)
    ? positive
    : [{ kind, label: kindLabels[kind] ?? "栏目", count: total ?? 0 }];

  return (
    <nav className="search__tabs" aria-label="按栏目筛选">
      <Link className="search__tab" href={searchHref(query, null)} prefetch={false}>
        全部{effective ? <small>{effective.total}</small> : null}<LinkPending />
      </Link>
      {rows.map(entry => (
        <Link
          key={entry.kind}
          className="search__tab"
          href={searchHref(query, entry.kind)}
          aria-current={entry.kind === kind ? "true" : undefined}
          prefetch={false}
        >
          {entry.label}{entry.count > 0 ? <small>{entry.count}</small> : null}<LinkPending />
        </Link>
      ))}
    </nav>
  );
}
