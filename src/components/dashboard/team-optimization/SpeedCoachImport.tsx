import { useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Upload, Loader2 } from "@/lib/icons";
import { BOAT_CLASSES, formatSplit } from "./constants";
import {
  parseSpeedCoachCsv, pieceTypeFor, guessLineup, type SpeedCoachSession,
} from "../../../../supabase/functions/_shared/coach/speedcoach.ts";
import { timeToMinutes, formatMinutes } from "../../../../supabase/functions/_shared/coach/time.ts";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const NO_LINEUP = "none";

interface Props {
  teamId: string;
  profileId: string;
  seasonId?: string | null;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

/**
 * Turns an NK SpeedCoach CSV into on-water results: one row per piece, tied to
 * the published lineup it was rowed in so every athlete in the boat gets it.
 * It writes results only. Nobody is notified.
 */
const SpeedCoachImport = ({ teamId, profileId, seasonId }: Props) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SpeedCoachSession | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [lineupId, setLineupId] = useState<string>(NO_LINEUP);
  const [boatClass, setBoatClass] = useState<string>("8+");

  const date = session?.date ?? null;

  const { data: lineups = [] } = useQuery({
    queryKey: ["speedcoach-lineups", teamId, date],
    queryFn: async () => {
      const { data } = await supabase
        .from("boat_lineups")
        .select("id, name, boat_class, boat_id, seats, practice_start_time")
        .eq("team_id", teamId)
        .eq("practice_date", date!)
        .not("published_at", "is", null);
      return data || [];
    },
    enabled: !!date,
  });

  // Preselect the lineup once the day's lineups are known.
  const guessed = useMemo(
    () => (session ? guessLineup(lineups, session.startMinutes, timeToMinutes) : null),
    [lineups, session],
  );
  const [guessApplied, setGuessApplied] = useState<string | null>(null);
  if (session && guessed && guessApplied !== `${date}:${guessed.id}`) {
    setGuessApplied(`${date}:${guessed.id}`);
    setLineupId(guessed.id);
  }

  const reset = () => {
    setError(null); setSession(null); setPicked([]); setLineupId(NO_LINEUP); setGuessApplied(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const onFile = async (file: File | undefined) => {
    reset();
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) { setError("That file is too big for a SpeedCoach export."); return; }
    const result = parseSpeedCoachCsv(await file.text());
    if ("error" in result) { setError(result.error); return; }
    if (!result.session.date) { setError("The file has no start date, so it can't be matched to a practice."); return; }
    setSession(result.session);
    setPicked(result.session.pieces.map((p) => p.index));
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!session?.date) throw new Error("No session loaded");
      const lineup = lineups.find((l: any) => l.id === lineupId) as any;
      const athleteIds: string[] = lineup && Array.isArray(lineup.seats)
        ? lineup.seats.filter((s: any) => s.user_id && s.seat_number !== 0).map((s: any) => s.user_id)
        : [];
      const pieces = session.pieces.filter((p) => picked.includes(p.index));

      // Skip pieces that were already imported or logged by hand.
      const { data: existing } = await supabase
        .from("onwater_results")
        .select("time_seconds, distance_meters")
        .eq("team_id", teamId)
        .eq("result_date", session.date);
      const already = (p: { time_s: number; distance_m: number }) =>
        (existing || []).some((r: any) =>
          Math.abs(Number(r.time_seconds) - p.time_s) < 0.05 && Number(r.distance_meters) === p.distance_m);
      const fresh = pieces.filter((p) => !already(p));

      if (fresh.length > 0) {
        const label = session.name ? `Imported from SpeedCoach: ${session.name}` : "Imported from SpeedCoach";
        const rows = fresh.map((p) => ({
          team_id: teamId,
          result_date: session.date,
          piece_type: pieceTypeFor(p.distance_m, p.time_s),
          distance_meters: p.distance_m,
          time_seconds: p.time_s,
          avg_split_seconds: p.split_s,
          stroke_rate: p.stroke_rate,
          splits: p.splits.length > 0 ? p.splits : null,
          boat_class: lineup?.boat_class ?? boatClass,
          boat_id: lineup?.boat_id ?? null,
          lineup_id: lineup?.id ?? null,
          athlete_ids: athleteIds.length > 0 ? athleteIds : null,
          season_id: seasonId || null,
          notes: label,
          created_by: profileId,
          logged_by: profileId,
        }));
        const { error: insertError } = await supabase.from("onwater_results").insert(rows as any);
        if (insertError) throw insertError;
      }
      return { added: fresh.length, skipped: pieces.length - fresh.length };
    },
    onSuccess: ({ added, skipped }) => {
      const pieceWord = (n: number) => (n === 1 ? "piece" : "pieces");
      toast({
        title: added > 0 ? `Added ${added} ${pieceWord(added)}` : "Nothing new to add",
        description: skipped > 0 ? `${skipped} ${pieceWord(skipped)} were already in your results.` : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ["onwater-results", teamId] });
      setOpen(false);
      reset();
    },
    onError: (e: Error) => toast({ title: "Import failed", description: e.message, variant: "destructive" }),
  });

  const toggle = (index: number, on: boolean) =>
    setPicked((p) => (on ? [...p, index] : p.filter((i) => i !== index)));

  return (
    <>
      <Button size="sm" variant="outline" className="gap-2" onClick={() => setOpen(true)}>
        <Upload className="h-4 w-4" />Import SpeedCoach
      </Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import from SpeedCoach</DialogTitle>
            <DialogDescription>
              In NK LiNK Logbook, open the session and export it as CSV, then choose the file here.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}

            {session && (
              <>
                <div className="panel p-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="label-caption">Session</p>
                    <p className="text-sm font-medium">{session.name || "Unnamed"}</p>
                  </div>
                  <div>
                    <p className="label-caption">Rowed</p>
                    <p className="text-sm font-medium">
                      {session.date}{session.startMinutes !== null ? ` at ${formatMinutes(session.startMinutes)}` : ""}
                    </p>
                  </div>
                </div>

                {session.pieces.length === 0 ? (
                  <p className="text-sm text-muted-foreground">This session has no pieces of 100 m or more to import.</p>
                ) : (
                  <div className="space-y-2">
                    <Label>Pieces to add</Label>
                    <div className="panel divide-y divide-border">
                      {session.pieces.map((p) => (
                        <label key={p.index} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer">
                          <Checkbox
                            checked={picked.includes(p.index)}
                            onCheckedChange={(v) => toggle(p.index, v === true)}
                          />
                          <span className="w-16 data-value">{p.distance_m}m</span>
                          <span className="w-16 data-value">{formatTime(p.time_s)}</span>
                          <span className="w-16 data-value">{formatSplit(p.split_s)}</span>
                          <span className="text-muted-foreground">{p.stroke_rate ? `${p.stroke_rate} spm` : ""}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label>Lineup</Label>
                  <Select value={lineupId} onValueChange={setLineupId}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {lineups.map((l: any) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name} ({l.boat_class}){l.practice_start_time ? `, ${formatMinutes(timeToMinutes(l.practice_start_time) ?? 0)}` : ""}
                        </SelectItem>
                      ))}
                      <SelectItem value={NO_LINEUP}>No lineup</SelectItem>
                    </SelectContent>
                  </Select>
                  {lineups.length === 0 && (
                    <p className="text-xs text-muted-foreground">No published lineup on {session.date}, so these won't be tied to athletes.</p>
                  )}
                </div>

                {lineupId === NO_LINEUP && (
                  <div className="space-y-2">
                    <Label>Boat</Label>
                    <Select value={boatClass} onValueChange={setBoatClass}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {BOAT_CLASSES.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <Button
                  className="w-full"
                  onClick={() => save.mutate()}
                  disabled={save.isPending || picked.length === 0}
                >
                  {save.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Add {picked.length} {picked.length === 1 ? "piece" : "pieces"}
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SpeedCoachImport;
