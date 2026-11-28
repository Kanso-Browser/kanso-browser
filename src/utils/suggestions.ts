import { looksLikeAddress, SearchEngine } from "./resolveInput";

export type SuggestionKind = "navigate" | "search" | "bookmark" | "history";

export interface Suggestion {
  id: string;
  kind: SuggestionKind;
  label: string;
  detail?: string;
  target: string;
}

interface SavedPage {
  url: string;
  title: string;
}

interface HistoryPage extends SavedPage {
  visitedAt?: number;
}

interface BuildInput {
  query: string;
  engine: SearchEngine;
  bookmarks: readonly SavedPage[];
  history: readonly HistoryPage[];
  remote: readonly string[];
}

const MAX_TOTAL = 8;
const MAX_BOOKMARKS = 3;
const MAX_HISTORY = 3;
const MAX_PAST_SEARCHES = 2;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HALF_LIFE_DAYS = 14;
const SEARCH_HOST = /(^|\.)(google|bing|duckduckgo|brave|ecosia|startpage|qwant|yahoo)\./;
const HOME_PAGE_SEARCH_HOST = /(^|\.)(duckduckgo|qwant)\./;
const SCHEME_AND_WWW = /^https?:\/\/(www\.)?/;

type MatchQuality = "prefix" | "contains" | null;

function matchQuality(page: SavedPage, needle: string): MatchQuality {
  const url = page.url.toLowerCase();
  if (url.replace(SCHEME_AND_WWW, "").startsWith(needle)) return "prefix";
  if (url.includes(needle) || page.title.toLowerCase().includes(needle)) return "contains";
  return null;
}

// Stops early once enough prefix matches are found in newest-first entries.
function pickMatches<T extends SavedPage>(
  pages: readonly T[],
  needle: string,
  limit: number,
  seen: Set<string>,
): T[] {
  const prefixed: T[] = [];
  const others: T[] = [];

  for (const page of pages) {
    if (prefixed.length === limit) break;
    if (seen.has(page.url)) continue;

    const quality = matchQuality(page, needle);
    if (!quality) continue;

    seen.add(page.url);
    (quality === "prefix" ? prefixed : others).push(page);
  }

  return [...prefixed, ...others].slice(0, limit);
}

function visitWeight(visitedAt: number | undefined, now: number): number {
  if (visitedAt === undefined) return 1;
  return 0.5 ** (Math.max(0, now - visitedAt) / MS_PER_DAY / HALF_LIFE_DAYS);
}

function extractSearchQuery(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (!SEARCH_HOST.test(url.hostname)) return null;

    const isSearchPage =
      url.pathname.includes("search") || HOME_PAGE_SEARCH_HOST.test(url.hostname);
    if (!isSearchPage) return null;

    const param = url.hostname.includes("yahoo") ? "p" : "q";
    return url.searchParams.get(param)?.trim() || null;
  } catch {
    return null;
  }
}

function qualityOrder(quality: MatchQuality): number {
  return quality === "prefix" ? 1 : 0;
}

function rankPages(
  history: readonly HistoryPage[],
  needle: string,
  limit: number,
  seen: Set<string>,
  now: number,
): HistoryPage[] {
  const scored = new Map<string, { page: HistoryPage; score: number; quality: MatchQuality }>();

  for (const page of history) {
    if (seen.has(page.url) || extractSearchQuery(page.url)) continue;

    const existing = scored.get(page.url);
    if (existing) {
      existing.score += visitWeight(page.visitedAt, now);
      continue;
    }

    const quality = matchQuality(page, needle);
    if (quality) scored.set(page.url, { page, score: visitWeight(page.visitedAt, now), quality });
  }

  const best = Array.from(scored.values())
    .sort((a, b) => qualityOrder(b.quality) - qualityOrder(a.quality) || b.score - a.score)
    .slice(0, limit);

  for (const { page } of best) seen.add(page.url);
  return best.map(({ page }) => page);
}

function rankPastSearches(
  history: readonly HistoryPage[],
  needle: string,
  limit: number,
  now: number,
): string[] {
  const scored = new Map<string, { text: string; score: number; quality: MatchQuality }>();

  for (const page of history) {
    const text = extractSearchQuery(page.url);
    if (!text) continue;

    const key = text.toLowerCase();
    if (key === needle) continue;

    const existing = scored.get(key);
    if (existing) {
      existing.score += visitWeight(page.visitedAt, now);
      continue;
    }

    const quality: MatchQuality = key.startsWith(needle)
      ? "prefix"
      : key.includes(needle)
        ? "contains"
        : null;
    if (quality) scored.set(key, { text, score: visitWeight(page.visitedAt, now), quality });
  }

  return Array.from(scored.values())
    .sort((a, b) => qualityOrder(b.quality) - qualityOrder(a.quality) || b.score - a.score)
    .slice(0, limit)
    .map(({ text }) => text);
}

function typedRow(query: string, engine: SearchEngine): Suggestion {
  return looksLikeAddress(query)
    ? { id: "typed", kind: "navigate", label: query, detail: "Open address", target: query }
    : { id: "typed", kind: "search", label: query, detail: engine.name, target: query };
}

function pageRow(kind: "bookmark" | "history", page: SavedPage): Suggestion {
  const hasDistinctTitle = page.title !== "" && page.title !== page.url;
  return {
    id: `${kind}:${page.url}`,
    kind,
    label: hasDistinctTitle ? page.title : page.url,
    detail: hasDistinctTitle ? page.url : undefined,
    target: page.url,
  };
}

function searchRow(text: string): Suggestion {
  return { id: `search:${text}`, kind: "search", label: text, target: text };
}

function pastSearchRow(text: string): Suggestion {
  return { id: `past:${text}`, kind: "history", label: text, target: text };
}

// Keeps typed input first so Enter preserves expected address/search behavior.
export function buildSuggestions({
  query,
  engine,
  bookmarks,
  history,
  remote,
}: BuildInput): Suggestion[] {
  const needle = query.toLowerCase();
  const seen = new Set<string>();
  const now = Date.now();

  const rows: Suggestion[] = [
    typedRow(query, engine),
    ...pickMatches(bookmarks, needle, MAX_BOOKMARKS, seen).map((page) =>
      pageRow("bookmark", page),
    ),
    ...(looksLikeAddress(query)
      ? []
      : rankPastSearches(history, needle, MAX_PAST_SEARCHES, now).map(pastSearchRow)),
    ...rankPages(history, needle, MAX_HISTORY, seen, now).map((page) =>
      pageRow("history", page),
    ),
  ].slice(0, MAX_TOTAL);

  const shown = new Set(rows.map((row) => row.label.toLowerCase()));

  for (const text of remote) {
    if (rows.length >= MAX_TOTAL) break;

    const key = text.toLowerCase();
    if (key === needle || shown.has(key)) continue;

    shown.add(key);
    rows.push(searchRow(text));
  }

  return rows;
}