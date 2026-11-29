import { RefObject, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { browserApi, SuggestionsOverlayState } from "../services/browserApi";
import { SUGGESTION_LIST_GAP, suggestionListHeight } from "../utils/suggestionLayout";
import { Suggestion } from "../utils/suggestions";

interface UseSuggestionsOverlayOptions {
  anchorRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  suggestions: Suggestion[];
  activeIndex: number;
  onPick: (target: string) => void;
}

function logOverlayError(action: string) {
  return (err: unknown) => console.error(`[Kanso] suggestions overlay ${action} error:`, err);
}

// Separate native webview keeps suggestions above page content without shifting browser chrome layout.
export function useSuggestionsOverlay({
  anchorRef,
  isOpen,
  suggestions,
  activeIndex,
  onPick,
}: UseSuggestionsOverlayOptions) {
  const latestState = useRef<SuggestionsOverlayState>({ suggestions, activeIndex });
  const onPickRef = useRef(onPick);
  const latestIntentId = useRef(0);
  const commandQueue = useRef<Promise<void>>(Promise.resolve());

  useLayoutEffect(() => {
    latestState.current = { suggestions, activeIndex };
    onPickRef.current = onPick;
  });

  const enqueue = useCallback((task: () => Promise<unknown>) => {
    commandQueue.current = commandQueue.current.then(task).then(
      () => undefined,
      logOverlayError("command"),
    );
  }, []);

  const hide = useCallback(() => {
    latestIntentId.current += 1;
    enqueue(() => browserApi.hideSuggestions());
  }, [enqueue]);

  useEffect(() => {
    enqueue(() => browserApi.initSuggestionsOverlay());

    const subscriptions = Promise.all([
      browserApi.onSuggestionPick((target) => onPickRef.current(target)),
      browserApi.onOverlayReady(() => {
        void browserApi.emitSuggestions(latestState.current);
      }),
    ]);

    return () => {
      void subscriptions.then((unsubscribeAll) => unsubscribeAll.forEach((fn) => fn()));
      hide();
    };
  }, [enqueue, hide]);

  useEffect(() => {
    if (!isOpen) hide();
  }, [isOpen, hide]);

  const renderedStateKey = `${activeIndex}|${suggestions.map((s) => s.id).join("|")}`;

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!isOpen || !anchor) return;

    const rect = anchor.getBoundingClientRect();
    const { suggestions: rows, activeIndex: highlighted } = latestState.current;
    const intentId = ++latestIntentId.current;

    enqueue(async () => {
      if (intentId !== latestIntentId.current) return;
      await browserApi.emitSuggestions({ suggestions: rows, activeIndex: highlighted });

      if (intentId !== latestIntentId.current) return;
      await browserApi.showSuggestions({
        x: rect.left,
        y: rect.bottom + SUGGESTION_LIST_GAP,
        width: rect.width,
        height: suggestionListHeight(rows.length),
      });
    });
  }, [isOpen, renderedStateKey, anchorRef, enqueue]);
}