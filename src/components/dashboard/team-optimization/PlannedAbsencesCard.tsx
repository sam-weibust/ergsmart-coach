import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, X } from "@/lib/icons";
import { usePlannedAbsences } from "@/hooks/usePlannedAbsences";
import { addDays, localClock } from "../../../../supabase/functions/_shared/coach/time.ts";
import {
  ABSENCE_REASONS, formatRange, reasonLabel, validateAbsence,
} from "../../../../supabase/functions/_shared/coach/absences.ts";

interface Props {
  teamId: string;
  userId: string;
}

const deviceToday = () => {
  let tz: string | undefined;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* default zone */ }
  return localClock(new Date(), tz).date;
};

/**
 * Athlete side of planned absences: "Days I'll miss". Only the athlete and
 * their coaches can see these. Hidden until the planned_absences table exists.
 */
const PlannedAbsencesCard = ({ teamId, userId }: Props) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = deviceToday();
  const { data } = usePlannedAbsences(teamId, today, addDays(today, 365), userId);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ start_date: today, end_date: today, reason: "exam", note: "" });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["planned-absences", teamId] });

  const add = useMutation({
    mutationFn: async () => {
      const problem = validateAbsence(form, today);
      if (problem) throw new Error(problem);
      const { error } = await (supabase as any).from("planned_absences").insert({
        team_id: teamId, user_id: userId, start_date: form.start_date, end_date: form.end_date,
        reason: form.reason, note: form.note.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Saved", description: "Your coaches will see these days when they build lineups." });
      setAdding(false);
      setForm({ start_date: today, end_date: today, reason: "exam", note: "" });
      refresh();
    },
    onError: (e: Error) => toast({ title: "Couldn't save", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from("planned_absences").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e: Error) => toast({ title: "Couldn't remove", description: e.message, variant: "destructive" }),
  });

  if (!data?.available) return null;

  return (
    <div className="panel">
      <div className="flex items-center justify-between gap-2">
        <p className="label-caption">Days I'll miss</p>
        {!adding && (
          <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={() => setAdding(true)}>
            <Plus size={16} strokeWidth={1.5} />Add days
          </Button>
        )}
      </div>

      {data.absences.length === 0 && !adding && (
        <p className="mt-2 text-sm text-muted-foreground">
          Missing practice for an exam or a college visit? Add it here so your coach can plan lineups around it.
        </p>
      )}

      {data.absences.length > 0 && (
        <ul className="mt-2 divide-y divide-border">
          {data.absences.map((a) => (
            <li key={a.id} className="flex min-h-11 items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-base text-foreground">{formatRange(a.start_date, a.end_date)}</p>
                <p className="truncate text-sm text-muted-foreground">{reasonLabel(a.reason)}{a.note ? `: ${a.note}` : ""}</p>
              </div>
              <Button
                size="icon" variant="ghost" className="h-10 w-10 shrink-0"
                aria-label={`Remove ${formatRange(a.start_date, a.end_date)}`}
                onClick={() => a.id && remove.mutate(a.id)}
                disabled={remove.isPending}
              >
                <X size={16} strokeWidth={1.5} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => { e.preventDefault(); add.mutate(); }}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="absence-start">First day</Label>
              <Input id="absence-start" type="date" min={today} value={form.start_date}
                onChange={(e) => setForm((f) => ({
                  ...f, start_date: e.target.value, end_date: f.end_date < e.target.value ? e.target.value : f.end_date,
                }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="absence-end">Last day</Label>
              <Input id="absence-end" type="date" min={form.start_date} value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Reason</Label>
            <Select value={form.reason} onValueChange={(v) => setForm((f) => ({ ...f, reason: v }))}>
              <SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ABSENCE_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="absence-note">Note for your coach <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="absence-note" maxLength={200} value={form.note} placeholder="e.g. AP Chem exam"
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={add.isPending}>Save</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
};

export default PlannedAbsencesCard;
