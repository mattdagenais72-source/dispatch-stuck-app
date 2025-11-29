import { useEffect, useRef } from "react";

export const useDriverStability = () => {
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Start persistent ping when component mounts
    startPersistentPing();

    // Notify service worker to start background ping
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'START_PING' });
    }

    return () => {
      // Clean up on unmount
      stopPersistentPing();
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'STOP_PING' });
      }
    };
  }, []);

  const startPersistentPing = () => {
    if (pingIntervalRef.current) return;

    // Ping every 20 seconds to keep session alive
    pingIntervalRef.current = setInterval(() => {
      // Light ping to keep connection active
      fetch('/driver', { method: 'HEAD' }).catch(() => {});
      
      // Keep localStorage timestamp updated
      localStorage.setItem('last_activity', new Date().toISOString());
    }, 20000);
  };

  const stopPersistentPing = () => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
  };

  return { startPersistentPing, stopPersistentPing };
};

