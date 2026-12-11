"use client";

import { useRef, useState } from "react";
import { MAX_QUERY } from "../lib/search.ts";
import { saveRecentQuery } from "./search-history";

/**
 * Search page form with a quiet inline clear button and recent-query persistence on submit.
 * Plain GET submission still works without JavaScript.
 */
export function SearchForm({ initialQuery, kind }: { initialQuery: string; kind: string | null }) {
  const [value, setValue] = useState(initialQuery.slice(0, MAX_QUERY));
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <form
      className="search__form"
      role="search"
      action="/search"
      method="get"
      onSubmit={() => {
        if (value.trim()) saveRecentQuery(value);
      }}
    >
      <button type="submit" className="search__submit" aria-label="搜索">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="8" cy="8" r="5" />
          <path d="m12 12 3.5 3.5" />
        </svg>
      </button>
      <input
        ref={inputRef}
        className="search__input"
        type="search"
        name="q"
        value={value}
        onChange={event => setValue(event.target.value)}
        maxLength={MAX_QUERY}
        placeholder="搜标题和正文"
        aria-label="搜索内容"
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={!initialQuery}
      />
      {value ? (
        <button
          type="button"
          className="search__clear"
          aria-label="清空输入"
          onClick={() => {
            setValue("");
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      ) : null}
      {kind ? <input type="hidden" name="kind" value={kind} /> : null}
    </form>
  );
}
