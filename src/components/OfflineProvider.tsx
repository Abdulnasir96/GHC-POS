"use client";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase/client";
import { cacheUser, clearUser, startSyncLoop } from "@/lib/offline";

export default function OfflineProvider() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => { /* abaikan */ });
    }
    startSyncLoop();
    void cacheUser();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void cacheUser();
      if (event === "SIGNED_OUT") {
        void clearUser();
        if ("caches" in window) caches.keys().then((keys) => keys.filter((k) => k.endsWith("-pages")).forEach((k) => caches.delete(k)));
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return null;
}
