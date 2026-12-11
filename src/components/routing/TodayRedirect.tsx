import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { getRoleHomePath } from "./roleHome";

/**
 * Catch-all redirect for retired routes (global leaderboard, solo tools, Whoop, PR pages).
 * Signed-in coaches go to /teams/today, other signed-in users to /dashboard,
 * signed-out users to the landing page (web) or /auth (native).
 */
export default function TodayRedirect() {
  const [dest, setDest] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(async ({ data }) => {
      let target: string;
      if (data.session) {
        target = await getRoleHomePath(data.session.user.id);
      } else {
        target = Capacitor.isNativePlatform() ? "/auth" : "/";
      }
      if (!cancelled) setDest(target);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!dest) return null;
  return <Navigate to={dest} replace />;
}
