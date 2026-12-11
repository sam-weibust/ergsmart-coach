import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flag, Pencil } from "@/lib/icons";
import { supabase } from "@/integrations/supabase/client";
import { fromTable } from "@/lib/rpc";
import {
  RACE_PLAN_PARTS, hasRacePlan, raceIsSoon, type RacePlan,
} from "../../../../supabase/functions/_shared/coach/teamTools.ts";
import RacePlanEditor from "./RacePlanEditor";

interface RaceLineup { id: string; race_name: string | null; race_date: string | null; boat_class: string | null; seats: unknown }
type PlanRow = RacePlan & { race_lineup_id: string };

const seatOf = (seats: unknown, me: string): number | null => {
  if (!Array.isArray(seats)) return null;
  const s = seats.find((x) => x && typeof x === "object" && (x as { user_id?: unknown }).user_id === me) as { seat_number?: unknown } | undefined;
  return typeof s?.seat_number === "number" ? s.seat_number : null;
};

/** Athlete Today: the race plan for a race today or tomorrow that you're in. The cox can write it here. */
const RacePlanCard = ({ teamId, me, today }: { teamId: string; me: string; today: string }) => {
  const [editing, setEditing] = useState<RaceLineup | null>(null);

  const { data } = useQuery({
    queryKey: ["race-plans", teamId, today, me],
    queryFn: async () => {
      const { data: lineups } = await (supabase as any).from("race_lineups")
        .select("id, race_name, race_date, boat_class, seats").eq("team_id", teamId).gte("race_date", today)
        .order("race_date", { ascending: true }).limit(20);
      const mine = ((lineups ?? []) as RaceLineup[])
        .filter((l) => raceIsSoon(l.race_date, today) && seatOf(l.seats, me) !== null);
      if (mine.length === 0) return { mine, plans: [] as PlanRow[] };
      const { data: plans, error } = await fromTable("race_plans")
        .select("race_lineup_id, start_plan, base_plan, moves, sprint_plan, notes").in("race_lineup_id", mine.map((l) => l.id));
      return { mine, plans: error ? [] : ((plans as PlanRow[] | null) ?? []) };
    },
  });

  const shown = (data?.mine ?? []).filter((l) => seatOf(l.seats, me) === 0 || hasRacePlan(data?.plans.find((p) => p.race_lineup_id === l.id)));
  if (shown.length === 0) return null;

  return (
    <>
      {shown.map((l) => {
        const plan = data?.plans.find((p) => p.race_lineup_id === l.id) ?? null;
        const isCox = seatOf(l.seats, me) === 0;
        const when = raceIsSoon(l.race_date, today) === "today" ? "Today" : "Tomorrow";
        return (
          <Card key={l.id} className="border-primary/30" data-testid="race-plan-card">
            <CardContent className="pt-4 pb-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold flex items-center gap-2"><Flag className="h-4 w-4 text-primary" />Race plan</p>
                  <p className="text-xs text-muted-foreground">{when}: {l.race_name || "Race"}{l.boat_class ? `, ${l.boat_class}` : ""}</p>
                </div>
                {isCox && (
                  <Button size="sm" variant="outline" className="h-8" onClick={() => setEditing(l)}>
                    <Pencil className="mr-1 h-3.5 w-3.5" />{hasRacePlan(plan) ? "Edit" : "Write the plan"}
                  </Button>
                )}
              </div>
              {hasRacePlan(plan) ? (
                <dl className="space-y-2">
                  {RACE_PLAN_PARTS.filter(({ key }) => plan?.[key]).map(({ key, label }) => (
                    <div key={key}>
                      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                      <dd className="text-sm whitespace-pre-wrap">{plan?.[key]}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">You're coxing. Write the plan and your crew sees it here.</p>
              )}
            </CardContent>
          </Card>
        );
      })}
      {editing && (
        <RacePlanEditor open={!!editing} onOpenChange={(o) => !o && setEditing(null)} raceLineupId={editing.id}
          raceName={editing.race_name || "Race"} plan={data?.plans.find((p) => p.race_lineup_id === editing.id) ?? null} />
      )}
    </>
  );
};

export default RacePlanCard;
