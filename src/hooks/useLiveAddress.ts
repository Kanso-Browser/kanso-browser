import { useEffect } from "react";
import { browserApi } from "../services/browserApi";
import { normalizeUrl, useBrowserStore } from "../store/useBrowserStore";
import { faviconUrlFor } from "../utils/favicon";
import { isInternalUrl } from "../utils/internalPages";

const POLL_INTERVAL_MS = 500;

function isWebUrl(url: string): boolean {
  return url.startsWith("http://") || url.startsWith("https://");
}

// Polls active tab URL to catch SPA navigation (pushState/replaceState) that doesn't trigger native load events.
export function useLiveAddress(isEditing: boolean) {
  const activeTabId = useBrowserStore((state) => state.activeTabId);

  useEffect(() => {
    if (isEditing) return;

    let isCancelled = false;
    let isPolling = false;

    const syncCurrentTabUrl = async () => {
      if (isPolling) return;
      isPolling = true;

      try {
        const currentTab = useBrowserStore.getState().tabs.find((tab) => tab.id === activeTabId);
        if (!currentTab || currentTab.isLoading || isInternalUrl(currentTab.url)) return;

        const url = await browserApi.getTabUrl(activeTabId);
        if (isCancelled || !url || !isWebUrl(url)) return;

        useBrowserStore.setState((state) => {
          const tab = state.tabs.find((item) => item.id === activeTabId);
          if (!tab || tab.isLoading || normalizeUrl(tab.url) === normalizeUrl(url)) return state;

          const history = state.histories[activeTabId];
          const normalized = normalizeUrl(url);
          const entries = history
            ? [...history.entries.slice(0, history.index + 1), normalized]
            : null;

          return {
            tabs: state.tabs.map((item) =>
              item.id === activeTabId ? { ...item, url, favicon: faviconUrlFor(url) } : item,
            ),
            addressInput: state.activeTabId === activeTabId ? url : state.addressInput,
            histories:
              history && entries
                ? {
                    ...state.histories,
                    [activeTabId]: { entries, index: entries.length - 1 },
                  }
                : state.histories,
          };
        });
      } catch {
        // Ignore transient errors if the tab was closed mid-poll.
      } finally {
        isPolling = false;
      }
    };

    const timer = window.setInterval(() => void syncCurrentTabUrl(), POLL_INTERVAL_MS);
    return () => {
      isCancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTabId, isEditing]);
}