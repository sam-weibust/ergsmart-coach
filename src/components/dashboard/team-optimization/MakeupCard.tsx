import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dumbbell, Loader2 } from "@/lib/icons";
import { callRpc } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import {
  parseMakeups, shortDay, makeupMessage, type Makeup,
} from "../../../../supabase/functions/_shared/coach/teamTools.ts";

export const useMakeups = (teamId: string) => useQuery({
  queryKey: ["makeups", teamId],
  queryFn: async () => {
    const { data, error } = await callRpc<unknown>("team_makeups", { _team_id: teamId });
    // Before the migration is applied the call doesn't exist: show nothing.
    return error ? [] : parseMakeups(data);
  },
  staleTime: 60_000,
});

/** Athlete Today: practices missed this week that had a posted workout. */
const MakeupCard = ({ teamId }: { teamId: string }) => {
  const qc = useQueryClient();
  const { data = [] } = useMakeups(teamId);
  const owed = data.filter((m) => m.status === "owed");
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  if (owed.length === 0 && !msg) return null;

  const finish = async (m: Makeup) => {
    setBusy(true);
    const { data: r, error } = await callRpc<string>("finish_makeup", { _team_id: teamId, _missed_date: m.missed_date, _note: note });
    setBusy(false);
    setMsg(makeupMessage(error ? null : r));
    if (r === "done") { setOpen(null); setNote(""); qc.invalidateQueries({ queryKey: ["makeups", teamId] }); }
  };

  return (
    <Card data-testid="makeup-card">
      <CardContent className="pt-4 pb-4 space-y-3">
        <p className="text-sm font-semibold flex items-center gap-2"><Dumbbell className="h-4 w-4 text-primary" />Make-up workouts</p>
        {owed.length > 0 && <p className="text-xs text-muted-foreground">You missed {owed.length === 1 ? "a practice" : `${owed.length} practices`} this week. Do the workout on your own, then mark it done.</p>}
        {owed.map((m) => {
          const key = m.missed_date;
          return (
            <div key={key} className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{shortDay(m.missed_date)}: {m.title}</p>
                  {m.detail && <p className="text-xs text-muted-foreground whitespace-pre-wrap">{m.detail}</p>}
                </div>
                {open !== key && (
                  <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => { setOpen(key); setNote(""); setMsg(null); }}>I did it</Button>
                )}
              </div>
              {open === key && (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); finish(m); }}>
                  <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200}
                    placeholder="Optional note, like where you did it" className="h-9 text-sm" aria-label="Note for your coach" />
                  <Button type="submit" size="sm" className="h-9 shrink-0" disabled={busy}>
                    {busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Mark done
                  </Button>
                </form>
              )}
            </div>
          );
        })}
        {msg && <p role="status" className={cn("text-xs", msg.ok ? "text-success" : "text-destructive")}>{msg.text}</p>}
      </CardContent>
    </Card>
  );
};

export default MakeupCard;
