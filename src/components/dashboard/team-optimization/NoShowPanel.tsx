import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { MessageCircle } from "@/lib/icons";
import { localClock, timeToMinutes, formatMinutes } from "../../../../supabase/functions/_shared/coach/time.ts";
import {
  findNoShows, practiceHasStarted, practiceStartMinutes, type RosterMember,
} from "../../../../supabase/functions/_shared/coach/noShow.ts";

interface Props {
  teamId: string;
  teamMembers: any[];
  /** today's lineups as CoachTodayView already loads them */
  lineups: any[];
  /** today's attendance rows (check-ins) */
  checkIns: any[];
  /** athletes with a planned absence covering today */
  excusedUserIds?: string[];
  onMessage: (athleteId: string) => void;
}

const deviceZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; }
};

/**
 * No-show alert, in the app: once practice has started, who the coach
 * expected and hasn't heard from, each with a Message button.
 * Shown only after the earliest published lineup's start time.
 */
const NoShowPanel = ({ teamId, teamMembers, lineups, checkIns, excusedUserIds = [], onMessage }: Props) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const published = useMemo(() => lineups.filter((l: any) => l?.published_at), [lineups]);
  const lineupIds = useMemo(() => published.map((l: any) => l.id), [published]);

  const { data: rsvps = [] } = useQuery({
    queryKey: ["no-show-rsvps", teamId, lineupIds.join(",")],
    queryFn: async () => {
      const { data } = await supabase.from("practice_attendance").select("user_id, status").in("lineup_id", lineupIds);
      return data || [];
    },
    enabled: lineupIds.length > 0,
  });

  const clock = localClock(now, deviceZone());
  const start = practiceStartMinutes(published, timeToMinutes);
  if (!practiceHasStarted(start, clock.minutes)) return null;

  const roster: RosterMember[] = teamMembers.map((m: any) => ({
    user_id: m.user_id,
    name: m.profile?.full_name || m.profile?.username || "Unnamed",
    role: m.profile?.role ?? m.role,
  }));
  const { noShows, excused, expected } = findNoShows({
    roster, lineups: published, checkIns, rsvps, excusedUserIds,
  });
  if (expected.length === 0) return null;

  return (
    <section className="panel" aria-labelledby="no-show-heading">
      <div className="flex items-baseline justify-between gap-2">
        <div id="no-show-heading" className="label-caption">Not checked in</div>
        <span className="text-xs text-muted-foreground">Practice started {formatMinutes(start!)}</span>
      </div>
      {noShows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Everyone you expected has checked in.</p>
      ) : (
        <>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="data-value text-3xl leading-none text-foreground">{noShows.length}</span>
            <span className="text-sm text-muted-foreground">of {expected.length} expected</span>
          </div>
          <ul className="mt-2 divide-y divide-border">
            {noShows.map((m) => (
              <li key={m.user_id} className="flex min-h-11 items-center gap-2 py-1.5">
                <span className="flex-1 truncate text-base text-foreground">{m.name}</span>
                <Button
                  size="sm" variant="outline" className="h-9 gap-1.5"
                  onClick={() => onMessage(m.user_id)}
                  aria-label={`Message ${m.name}`}
                >
                  <MessageCircle size={16} strokeWidth={1.5} />
                  Message
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {excused.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Told you ahead of time: {excused.map((m) => m.name).join(", ")}
        </p>
      )}
    </section>
  );
};

export default NoShowPanel;
