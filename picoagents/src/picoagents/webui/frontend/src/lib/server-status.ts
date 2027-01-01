/**
 * Knows whether the server answers. Nothing is polled while it does: a failed
 * request starts the checks, and a good answer ends them.
 */

import { useEffect, useRef, useState } from "react";
import { SERVER_UNREACHABLE, apiClient } from "@/services/api";

const RETRY_MS = 2000;

/** Returns false while the server is gone; calls `onReturn` when it is back. */
export function useServerStatus(onReturn: () => void): boolean {
  const [isReachable, setIsReachable] = useState(true);
  const onReturnRef = useRef(onReturn);
  useEffect(() => {
    onReturnRef.current = onReturn;
  }, [onReturn]);

  useEffect(() => {
    const handleLoss = () => setIsReachable(false);
    window.addEventListener(SERVER_UNREACHABLE, handleLoss);
    return () => window.removeEventListener(SERVER_UNREACHABLE, handleLoss);
  }, []);

  useEffect(() => {
    if (isReachable) return;
    const timer = window.setInterval(async () => {
      try {
        await apiClient.getHealth();
      } catch {
        return; // still gone
      }
      setIsReachable(true);
      onReturnRef.current();
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [isReachable]);

  return isReachable;
}
