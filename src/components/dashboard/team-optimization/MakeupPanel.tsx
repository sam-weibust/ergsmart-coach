import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dumbbell } from "@/lib/icons";
import { useToast } from "@/hooks/use-toast";
import { callRpc } from "@/lib/rpc";
import { shortDay, makeupCounts, makeupMessage, type Makeup } from "../../../../supabase/functions/_shared/coach/teamTools.ts";
import { useMakeups } from "./MakeupCard";

/** Coach Today: who owes a make-up from this week, who has done it. Hidden when nobody does. */
const MakeupPanel = ({ teamId }: { teamId: string }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data = [] } = useMakeups(teamId);
  const [busy, setBusy] = useState<string | null>(null);
  const shown = data.filter((m) => m.status !== "excused");
  if (shown.length === 0) return null;

  const excuse = async (m: Makeup) => {
    const key = m.user_id + m.missed_date;
    setBusy(key);
    const { data: r, error } = await callRpc<string>("excuse_makeup", { _team_id: teamId, _user_id: m.user_id, _missed_date: m.missed_date });
    setBusy(null);
    const res = makeupMessage(error ? null : r);
    toast({ title: res.ok ? `${m.name}'s make-up is excused` : res.text, variant: res.ok ? undefined : "destructive" });
    qc.invalidateQueries({ queryKey: ["makeups", teamId] });
  };

  return (
    <section className="panel space-y-2" data-testid="makeup-panel">
        <div className="flex items-center justify-between gap-2">
          <p className="label-caption flex items-center gap-2"><Dumbbell className="h-4 w-4 text-primary" />Make-up workouts</p>
          <span className="text-xs text-muted-foreground">{makeupCounts(data)}</span>
        </div>
        <p className="text-xs text-muted-foreground">Athletes who missed a practice with a posted workout this week.</p>
        <ul className="divide-y divide-border">
          {shown.map((m) => (
            <li key={m.user_id + m.missed_date} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{m.name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {shortDay(m.missed_date)}: {m.title}{m.note ? ` · "${m.note}"` : ""}
                </p>
              </div>
              {m.status === "done"
                ? <Badge variant="outline" className="border-success/40 text-success">Done</Badge>
                : <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy === m.user_id + m.missed_date} onClick={() => excuse(m)}>Excuse</Button>}
            </li>
          ))}
        </ul>
    </section>
  );
};

export default MakeupPanel;
