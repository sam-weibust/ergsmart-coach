import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Check, Loader2, Maximize2, RotateCcw, Search, Smartphone } from "@/lib/icons";
import { callRpc } from "@/lib/rpc";
import { localToday } from "@/lib/dates";
import { checkInTiles, countIn, filterTiles, resultMessage, secondsLeft, type CheckInTile } from "@/lib/checkin";
import { usePlannedAbsences } from "@/hooks/usePlannedAbsences";
import { awayLabels } from "../../supabase/functions/_shared/coach/absences.ts";
import { cn } from "@/lib/utils";

interface CodeInfo { code: string; expires_at: string; date: string }

/**
 * The check-in screen a coach leaves on a tablet at the boathouse.
 * Athletes tap their name, or type the code shown here into CrewSync on
 * their phone. Coach-only: the database refuses everyone else.
 */
const BoathouseCheckIn = () => {
  const { teamId = "" } = useParams();
  const navigate = useNavigate();
  // Captains open this from the athlete Today screen
  const [search] = useSearchParams();
  const backTo = search.get("from") === "athlete" ? "/dashboard" : "/coach/today";
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [banner, setBanner] = useState<{ text: string; ok: boolean; undo?: CheckInTile } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const bannerTimer = useRef<number>();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) navigate("/auth", { replace: true });
      else setReady(true);
    });
  }, [navigate]);

  // Keep the tablet awake while the screen is open.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const take = () => nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
    take();
    const onVisible = () => { if (document.visibilityState === "visible") take(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); lock?.release().catch(() => {}); };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { data: codeInfo, error: codeError } = useQuery({
    queryKey: ["boathouse-code", teamId],
    enabled: ready && !!teamId,
    refetchInterval: 15_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await callRpc<CodeInfo>("boathouse_code", { _team_id: teamId });
      if (error) throw new Error(error.code === "42501" ? "coach_only" : error.message);
      return data as CodeInfo;
    },
  });
  const today = codeInfo?.date ?? localToday();
  const left = secondsLeft(codeInfo?.expires_at, now);
  useEffect(() => {
    if (codeInfo && left === 0) queryClient.invalidateQueries({ queryKey: ["boathouse-code", teamId] });
  }, [left, codeInfo, teamId, queryClient]);

  const { data: team } = useQuery({
    queryKey: ["boathouse-team", teamId],
    enabled: ready && !!teamId,
    queryFn: async () => {
      const { data } = await supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle();
      return data;
    },
  });

  const { data: members = [] } = useQuery({
    queryKey: ["boathouse-members", teamId],
    enabled: ready && !!teamId,
    queryFn: async () => {
      const { data } = await supabase
        .from("team_members")
        .select("user_id, profile:profiles(full_name, username, role)")
        .eq("team_id", teamId);
      return data ?? [];
    },
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["boathouse-attendance", teamId, today],
    enabled: ready && !!teamId,
    refetchInterval: 10_000,
    queryFn: async () => {
      // "*" so this works before and after the arrived_at column exists
      const { data } = await supabase.from("attendance").select("*").eq("team_id", teamId).eq("date", today);
      return (data ?? []) as unknown as { user_id: string; status: string; arrived_at?: string | null }[];
    },
  });

  const { data: absenceData } = usePlannedAbsences(teamId, today, today);
  const away = useMemo(() => awayLabels(absenceData?.absences ?? [], today), [absenceData, today]);
  const tiles = useMemo(() => checkInTiles(members as never[], attendance, away), [members, attendance, away]);
  const shown = filterTiles(tiles, query);
  const counts = countIn(tiles);

  const flash = (b: typeof banner) => {
    setBanner(b);
    window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => setBanner(null), b?.undo ? 10_000 : 4_000);
  };

  const tap = async (t: CheckInTile) => {
    if (busy) return;
    if (t.state === "in") { flash({ text: `${t.name} is already checked in.`, ok: true }); return; }
    setBusy(t.user_id);
    const { data, error } = await callRpc<string>("boathouse_check_in", { _team_id: teamId, _user_id: t.user_id });
    setBusy(null);
    const msg = resultMessage(error ? null : data, t.name.split(" ")[0]);
    flash({ ...msg, undo: data === "checked_in" ? t : undefined });
    setQuery("");
    queryClient.invalidateQueries({ queryKey: ["boathouse-attendance", teamId, today] });
  };

  const undo = async (t: CheckInTile) => {
    await callRpc("boathouse_undo", { _team_id: teamId, _user_id: t.user_id });
    flash({ text: `Undone. ${t.name.split(" ")[0]} is not checked in.`, ok: true });
    queryClient.invalidateQueries({ queryKey: ["boathouse-attendance", teamId, today] });
  };

  if (!ready || (!codeInfo && !codeError)) {
    return <div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (codeError) {
    const coachOnly = (codeError as Error).message === "coach_only";
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="max-w-sm text-base text-foreground">
          {coachOnly
            ? "Only a coach or captain of this team can open the boathouse check-in screen."
            : "The check-in screen couldn't load. Check the connection and try again."}
        </p>
        <Button asChild variant="outline"><Link to={backTo}>Back to Today</Link></Button>
      </div>
    );
  }

  const dateLabel = new Date(today + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <Button asChild variant="ghost" size="icon" aria-label="Back to Today">
            <Link to={backTo}><ArrowLeft className="h-5 w-5" /></Link>
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold">{team?.name ?? "Team"} check-in</h1>
            <p className="text-sm text-muted-foreground">{dateLabel} · {counts.in} of {counts.total} here</p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-2" aria-live="polite">
            <Smartphone className="h-5 w-5 text-muted-foreground" />
            <div>
              <div className="text-xs text-muted-foreground">Or type this code in CrewSync</div>
              <div className="flex items-baseline gap-2">
                <span className="data-value text-3xl tracking-[0.3em]">{codeInfo?.code}</span>
                <span className="text-xs text-muted-foreground">changes in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
              </div>
            </div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Full screen"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
            <Maximize2 className="h-5 w-5" />
          </Button>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find your name"
              className="h-12 pl-9 text-base" aria-label="Find your name" />
          </div>
        </div>
      </header>

      {banner && (
        <div role="status" className={cn(
          "mx-auto mt-3 flex max-w-5xl items-center justify-between gap-3 rounded-lg px-4 py-3 text-base",
          banner.ok ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
        )}>
          <span>{banner.text}</span>
          {banner.undo && (
            <Button variant="ghost" size="sm" onClick={() => undo(banner.undo!)}>
              <RotateCcw className="mr-1 h-4 w-4" /> Not me
            </Button>
          )}
        </div>
      )}

      <main className="mx-auto grid max-w-5xl grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((t) => (
          <button key={t.user_id} type="button" onClick={() => tap(t)} disabled={busy === t.user_id}
            className={cn(
              "flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border p-3 text-center transition-colors",
              t.state === "in" ? "border-success/40 bg-success/10" : "border-border bg-card hover:bg-muted active:bg-muted",
              t.state === "away" && "opacity-60",
            )}>
            <span className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold",
              t.state === "in" ? "bg-success text-success-foreground" : "bg-sunken text-muted-foreground",
            )}>
              {busy === t.user_id ? <Loader2 className="h-4 w-4 animate-spin" /> : t.state === "in" ? <Check className="h-5 w-5" /> : t.initials}
            </span>
            <span className="line-clamp-2 text-base font-medium">{t.name}</span>
            {t.note && <span className="text-xs text-muted-foreground">{t.note}</span>}
          </button>
        ))}
        {shown.length === 0 && (
          <p className="col-span-full py-8 text-center text-muted-foreground">
            {tiles.length === 0 ? "Nobody is on this team yet." : "No name matches that."}
          </p>
        )}
      </main>
    </div>
  );
};

export default BoathouseCheckIn;
