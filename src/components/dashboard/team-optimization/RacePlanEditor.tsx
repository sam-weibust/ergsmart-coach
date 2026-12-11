import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "@/lib/icons";
import { callRpc } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import {
  RACE_PLAN_PARTS, emptyRacePlan, racePlanMessage, type RacePlan,
} from "../../../../supabase/functions/_shared/coach/teamTools.ts";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  raceLineupId: string;
  raceName: string;
  plan: RacePlan | null;
}

/** Write the race plan for one race lineup. The cox of that boat or a coach. */
const RacePlanEditor = ({ open, onOpenChange, raceLineupId, raceName, plan }: Props) => {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<RacePlan>(plan ?? emptyRacePlan());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => { if (open) { setDraft(plan ?? emptyRacePlan()); setMsg(null); } }, [open, plan]);

  const save = async () => {
    setBusy(true);
    const { data, error } = await callRpc<string>("save_race_plan", {
      _race_lineup_id: raceLineupId, _start: draft.start_plan, _base: draft.base_plan,
      _moves: draft.moves, _sprint: draft.sprint_plan, _notes: draft.notes,
    });
    setBusy(false);
    const m = racePlanMessage(error ? null : data);
    setMsg(m);
    if (m.ok) {
      qc.invalidateQueries({ queryKey: ["race-plans"] });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Race plan: {raceName}</DialogTitle>
          <DialogDescription>The crew in this boat sees it on race day and the day before.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {RACE_PLAN_PARTS.map(({ key, label, hint, max }) => (
            <div key={key} className="space-y-1">
              <Label htmlFor={`rp-${key}`}>{label}</Label>
              <Textarea id={`rp-${key}`} rows={key === "moves" ? 4 : 2} maxLength={max} placeholder={hint}
                value={draft[key] ?? ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            </div>
          ))}
        </div>
        {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-success" : "text-destructive")}>{msg.text}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Save plan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RacePlanEditor;
