import test from "node:test";
import assert from "node:assert/strict";
import type { ContentDocument, DateRange } from "../contracts/content.ts";
import { bookJourneyData, bookReviewDocument } from "../src/lib/book-dates.ts";

const range = (start: string, end: string | null = null): DateRange => ({ start, end, precision: "date" });

test("bookJourneyData derives reading progress, finished timelines, and omits empty wishlist journeys", () => {
  const reading = bookJourneyData(
    { status: "reading", readingDate: range("2023-08-26", "2023-08-26"), pagesRead: 83, totalPages: 240, progressPercent: 34.6 },
    "Asia/Shanghai",
  );
  assert.deepEqual(reading, {
    mode: "reading",
    startLabel: "2023 年 8 月 26 日",
    percent: 34.6,
    progressWidth: "34.6%",
    endLabel: "83 / 240 页",
  });

  const readingNoProgress = bookJourneyData(
    { status: "reading", readingDate: null, pagesRead: null, totalPages: 256, progressPercent: null },
    "Asia/Shanghai",
  );
  assert.deepEqual(readingNoProgress, {
    mode: "reading",
    startLabel: "日期未记录",
    percent: null,
    progressWidth: "0%",
    endLabel: "在读",
  });

  const finishedSameYear = bookJourneyData(
    { status: "read", readingDate: range("2022-05-15", "2022-05-29"), pagesRead: 240, totalPages: 240, progressPercent: 100 },
    "Asia/Shanghai",
  );
  assert.ok(finishedSameYear && finishedSameYear.mode === "dates");
  assert.equal(finishedSameYear.oneYear, 2022);
  assert.equal(finishedSameYear.steps.length, 2);
  assert.equal(finishedSameYear.steps[0]!.label, "开始读");
  assert.equal(finishedSameYear.steps[0]!.gap, "用时 15 天");
  assert.equal(finishedSameYear.steps[1]!.label, "读完");

  const finishedCrossYear = bookJourneyData(
    { status: "read", readingDate: range("2022-12-28", "2023-01-05"), pagesRead: 300, totalPages: 300, progressPercent: 100 },
    "Asia/Shanghai",
  );
  assert.ok(finishedCrossYear && finishedCrossYear.mode === "dates");
  assert.equal(finishedCrossYear.oneYear, null);
  assert.equal(finishedCrossYear.steps[0]!.gap, "用时 9 天");

  const finishedOneDay = bookJourneyData(
    { status: "read", readingDate: range("2022-06-01", "2022-06-01"), pagesRead: 100, totalPages: 100, progressPercent: 100 },
    "Asia/Shanghai",
  );
  assert.ok(finishedOneDay && finishedOneDay.mode === "dates");
  assert.equal(finishedOneDay.steps.length, 1);
  assert.equal(finishedOneDay.steps[0]!.label, "读完");

  assert.equal(bookJourneyData({ status: "wishlist", readingDate: null, pagesRead: null, totalPages: 369, progressPercent: null }, "Asia/Shanghai"), null);
  assert.equal(bookJourneyData({ status: "read", readingDate: null, pagesRead: null, totalPages: 300, progressPercent: null }, "Asia/Shanghai"), null);
});

test("bookReviewDocument strips only a redundant leading 读后感 heading when rendered inside tabs", () => {
  const leadingHeadingDoc: ContentDocument = {
    completeness: "complete",
    toc: [{ id: "h1", title: "读后感", level: 1 }],
    blocks: [
      { id: "h1", type: "heading", level: 1, text: [{ text: "读后感" }] },
      { id: "p1", type: "paragraph", text: [{ text: "很喜欢这本书。" }] },
    ],
  };
  const stripped = bookReviewDocument(leadingHeadingDoc, true);
  assert.equal(stripped?.blocks.length, 1);
  assert.equal(stripped?.blocks[0]!.id, "p1");
  assert.deepEqual(stripped?.toc, []);

  // Outside a tab, keep the heading intact.
  assert.equal(bookReviewDocument(leadingHeadingDoc, false)?.blocks.length, 2);

  // When an epigraph precedes 读后感, preserve the heading as a section divider.
  const epigraphDoc: ContentDocument = {
    completeness: "complete",
    toc: [{ id: "h1", title: "读后感", level: 1 }],
    blocks: [
      { id: "p0", type: "paragraph", text: [{ text: "卷首摘句" }] },
      { id: "h1", type: "heading", level: 1, text: [{ text: "读后感" }] },
      { id: "p1", type: "paragraph", text: [{ text: "正文感想" }] },
    ],
  };
  assert.equal(bookReviewDocument(epigraphDoc, true)?.blocks.length, 3);
});
