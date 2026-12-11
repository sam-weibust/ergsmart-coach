import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronRight } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { usePlannedAbsences } from "@/hooks/usePlannedAbsences";
import { excusedChecker } from "../../../../supabase/functions/_shared/coach/absences.ts";
import { addDays, localClock } from "../../../../supabase/functions/_shared/coach/time.ts";
import {
  buildWeeklySummary, formatSplit, mondayOf, shortDate,
} from "../../../../supabase/functions/_shared/coach/weeklySummary.ts";

interface Props {
  teamId: string;
  teamMembers: any[];
}

const deviceZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; }
};

/**
 * The coach's weekly recap, in the app: attendance, new erg bests and who
 * missed two or more practices. The same numbers go out in the Sunday alert.
 */
const WeeklySummaryCard = ({ teamId, teamMembers }: Props) => {
  const [open, setOpen] = useState(false);
  const [weeksBack, setWeeksBack] = useState(0);
  const today = localClock(new Date(), deviceZone()).date;
  const weekStart = addDays(mondayOf(today), -7 * weeksBack);
  const weekEnd = addDays(weekStart, 6);
  // Days an athlete said ahead of time they'd miss count as excused, not missed.
  const { data: absenceData } = usePlannedAbsences(teamId, weekStart, weekEnd);
  const isExcused = excusedChecker(absenceData?.absences ?? []);

  const { data, isLoading } = useQuery({
    queryKey: ["coach-weekly-summary", teamId, weekStart],
    queryFn: async () => {
      const db = supabase as any;
      const [{ data: lineups }, { data: checkIns }, { data: scores }] = await Promise.all([
        db.from("boat_lineups").select("id, practice_date, practice_start_time, published_at, seats")
          .eq("team_id", teamId).gte("practice_date", weekStart).lte("practice_date", weekEnd),
        db.from("attendance").select("user_id, date, status").eq("team_id", teamId)
          .gte("date", weekStart).lte("date", weekEnd),
        db.from("erg_scores").select("user_id, test_type, recorded_at, time_seconds, avg_split_seconds, total_meters")
          .eq("team_id", teamId).lte("recorded_at", weekEnd),
      ]);
      const ids = (lineups ?? []).map((l: any) => l.id);
      const { data: rsvps } = ids.length
        ? await db.from("practice_attendance").select("lineup_id, user_id, status").in("lineup_id", ids)
        : { data: [] };
      return { lineups: lineups ?? [], checkIns: checkIns ?? [], scores: scores ?? [], rsvps: rsvps ?? [] };
    },
  });

  const summary = data && buildWeeklySummary({
    weekStart,
    through: weeksBack === 0 ? today : undefined,
    roster: teamMembers.map((m: any) => ({
      user_id: m.user_id, name: m.profile?.full_name || m.profile?.username || "Unnamed", role: m.profile?.role ?? m.role,
    })),
    lineups: data.lineups,
    checkIns: data.checkIns,
    rsvps: data.rsvps.map((r: any) => ({
      user_id: r.user_id, status: r.status, date: data.lineups.find((l: any) => l.id === r.lineup_id)?.practice_date,
    })),
    isExcused,
    ergScores: data.scores,
  });

  const rate = summary?.attendanceRate;
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <section className="panel">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left">
            <div>
              <div className="label-caption">
                {weeksBack === 0 ? "This week" : `Week of ${shortDate(weekStart)}`}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                {isLoading || !summary ? (
                  <span className="text-sm text-muted-foreground">Loading…</span>
                ) : summary.practiceDates.length === 0 ? (
                  <span className="text-sm text-muted-foreground">No practices logged yet</span>
                ) : (
                  <>
                    <span className="data-value text-3xl leading-none text-foreground">{rate === null || rate === undefined ? "–" : `${Math.round(rate * 100)}%`}</span>
                    <span className="text-sm text-muted-foreground">
                      attendance over {summary.practiceDates.length} {summary.practiceDates.length === 1 ? "practice" : "practices"}
                    </span>
                  </>
                )}
              </div>
            </div>
            <ChevronRight size={16} strokeWidth={1.5}
              className={cn("shrink-0 text-subtle transition-transform duration-fast", open && "rotate-90")} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {summary && (
            <div className="mt-3 space-y-4">
              <div>
                <div className="text-sm font-medium text-foreground">Missed 2 or more</div>
                {summary.missedTwoPlus.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nobody.</p>
                ) : (
                  <ul className="mt-1 divide-y divide-border">
                    {summary.missedTwoPlus.map((a) => (
                      <li key={a.user_id} className="flex min-h-10 items-center justify-between py-1.5 text-sm">
                        <span className="text-foreground">{a.name}</span>
                        <span className="text-muted-foreground">missed {a.missed} of {a.expected}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <div className="text-sm font-medium text-foreground">New erg bests</div>
                {summary.ergGains.length === 0 ? (
                  <p className="text-sm text-muted-foreground">None this week.</p>
                ) : (
                  <ul className="mt-1 divide-y divide-border">
                    {summary.ergGains.map((g) => (
                      <li key={`${g.user_id}-${g.test_type}`} className="flex min-h-10 items-center justify-between gap-2 py-1.5 text-sm">
                        <span className="text-foreground">{g.name} <span className="text-muted-foreground">{g.test_type}</span></span>
                        <span className="data-value text-foreground">
                          {g.unit === "m" ? `${g.value.toLocaleString()} m, +${g.improvement} m` : `${formatSplit(g.value)}, ${g.improvement}s faster`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex gap-2 text-sm">
                <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setWeeksBack((w) => w + 1)}>
                  Previous week
                </button>
                {weeksBack > 0 && (
                  <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setWeeksBack((w) => w - 1)}>
                    Next week
                  </button>
                )}
              </div>
            </div>
          )}
        </CollapsibleContent>
      </section>
    </Collapsible>
  );
};

export default WeeklySummaryCard;
