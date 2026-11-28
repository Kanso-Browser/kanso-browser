import { RefObject, useLayoutEffect, useMemo, useState } from "react";
import { useBookmarksStore } from "../store/useBookmarksStore";
import { useHistoryStore } from "../store/useHistoryStore";
import { buildCandidates, findCompletion } from "../utils/autocomplete";

export interface InlineCompletion {
  /** What the user actually typed. */
  typed: string;
  /** Typed text plus the suggested ending, as shown in the input. */
  full: string;
  /** URL to open when the user presses Enter. */
  target: string;
}

interface EditInfo {
  inputType: string;
  isComposing: boolean;
}

/**
 * Completes what the user types with the site they visit most, like modern
 * browsers: the suggested ending stays selected, so the next key replaces it
 * and Enter opens the completed site.
 */
export function useInlineAutocomplete(inputRef: RefObject<HTMLInputElement | null>) {
  const entries = useHistoryStore((state) => state.entries);
  const bookmarks = useBookmarksStore((state) => state.items);
  const candidates = useMemo(() => buildCandidates(entries, bookmarks), [entries, bookmarks]);

  const [completion, setCompletion] = useState<InlineCompletion | null>(null);

  /** Call on every user edit; returns the text the input should show. */
  const complete = (value: string, edit: EditInfo): string => {
    // Deleting must never bring the suggestion back, or it could not be erased.
    if (edit.inputType.startsWith("delete") || edit.isComposing) {
      setCompletion(null);
      return value;
    }

    const match = findCompletion(value, candidates);
    if (!match) {
      setCompletion(null);
      return value;
    }

    const full = value + match.suffix;
    setCompletion({ typed: value, full, target: match.target });
    return full;
  };

  const clear = () => setCompletion(null);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!completion || !input || input.value !== completion.full) return;
    input.setSelectionRange(completion.typed.length, completion.full.length);
  }, [completion, inputRef]);

  return { completion, complete, clear };
}