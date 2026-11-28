import { Bookmark } from "../store/useBookmarksStore";
import { HistoryEntry } from "../store/useHistoryStore";

export interface AutocompleteCandidate {
  /** Text offered to the user, without scheme or "www." (e.g. "github.com/user"). */
  text: string;
  /** Lowercase form of `text`, used for matching. */
  key: string;
  /** URL opened when the completion is accepted. */
  target: string;
  score: number;
  isPage: boolean;
}

export interface Completion {
  /** Part to append after what the user typed. */
  suffix: string;
  target: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** A visit loses half of its weight every two weeks, so recent habits win. */
const HALF_LIFE_DAYS = 14;
const BOOKMARK_BONUS = 8;
const LEADING_NOISE = /^(?:https?:\/\/)?(?:www\.)?/;

function parseWebUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function siteText(url: URL): string {
  return url.host.replace(/^www\./, "");
}

/** Pages with a query string are search results or app states, not places to jump to. */
function pageText(url: URL): string | null {
  if (url.search || url.pathname === "/") return null;
  return `${siteText(url)}${url.pathname.replace(/\/+$/, "")}`;
}

function register(
  candidates: Map<string, AutocompleteCandidate>,
  text: string,
  target: string,
  score: number,
  isPage: boolean,
) {
  const key = text.toLowerCase();
  const existing = candidates.get(key);

  // The first registration comes from the most recent visit, so it keeps the target.
  if (existing) {
    existing.score += score;
    return;
  }
  candidates.set(key, { text, key, target, score, isPage });
}

function registerUrl(
  candidates: Map<string, AutocompleteCandidate>,
  rawUrl: string,
  score: number,
) {
  const url = parseWebUrl(rawUrl);
  if (!url) return;

  register(candidates, siteText(url), `${url.protocol}//${url.host}`, score, false);

  const page = pageText(url);
  if (page) register(candidates, page, rawUrl, score, true);
}

/**
 * Ranks the sites and pages the user goes to most. Entries must be newest first.
 * Every visit counts, weighted by how recent it is, and bookmarks get a head start.
 */
export function buildCandidates(
  entries: HistoryEntry[],
  bookmarks: Bookmark[],
  now: number = Date.now(),
): AutocompleteCandidate[] {
  const candidates = new Map<string, AutocompleteCandidate>();

  for (const entry of entries) {
    const ageDays = Math.max(0, now - entry.visitedAt) / MS_PER_DAY;
    registerUrl(candidates, entry.url, 0.5 ** (ageDays / HALF_LIFE_DAYS));
  }

  for (const bookmark of bookmarks) {
    registerUrl(candidates, bookmark.url, BOOKMARK_BONUS);
  }

  return Array.from(candidates.values()).sort((a, b) => b.score - a.score);
}

/**
 * Best site (or page, once the user typed a "/") that starts with the input.
 * A scheme and "www." in the input are ignored for matching and kept as typed.
 */
export function findCompletion(
  input: string,
  candidates: AutocompleteCandidate[],
): Completion | null {
  if (/\s/.test(input)) return null;

  const body = input.replace(LEADING_NOISE, "").toLowerCase();
  if (!body) return null;

  const wantsPage = body.includes("/");

  for (const candidate of candidates) {
    if (candidate.isPage !== wantsPage) continue;
    if (candidate.key.length > body.length && candidate.key.startsWith(body)) {
      return { suffix: candidate.text.slice(body.length), target: candidate.target };
    }
  }
  return null;
}