import { useEffect } from "react";
import { browserApi } from "../services/browserApi";
import { useBrowserStore } from "../store/useBrowserStore";

export function useOpenTabRequests() {
  const createTab = useBrowserStore((state) => state.createTab);

  useEffect(() => {
    const subscription = browserApi.onOpenTabRequest((url) => {
      void createTab(url);
    });

    return () => {
      void subscription.then((stop) => stop());
    };
  }, [createTab]);
}