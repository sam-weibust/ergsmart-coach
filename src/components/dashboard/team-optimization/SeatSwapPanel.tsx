import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { callRpc, fromTable } from "@/lib/rpc";
import { localToday } from "@/lib/dates";
import {
  seatLabel, subCandidates, swapMessage, type SwapAttendance, type SwapMember,
} from "../../../../supabase/functions/_shared/coach/seatSwap.ts";

interface LineupLike { id: string; name?: string | null; seats?: unknown }
interface MemberLike {
  user_id: string;
  role?: string | null;
  profile?: { full_name?: string | null; username?: string | null; role?: string | null; is_coxswain?: boolean | null } | null;
}

interface Props {
  teamId: string;
  teamMembers: MemberLike[];
  /** every lineup for today, published or not */
  lineups: LineupLike[];
  attendance: SwapAttendance[];
  awayIds: string[];
}

interface Request { id: string; lineup_id: string; seat_number: number; user_id: string; note: string | null }

const nameOf = (m: MemberLike) => m.profile?.full_name?.trim() || m.profile?.username?.trim() || "Unnamed";

/** Seats athletes gave up today, with one-tap subs. Hidden when there are none. */
const SeatSwapPanel = ({ teamId, teamMembers, lineups, attendance, awayIds }: Props) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const today = localToday();
  const [busy, setBusy] = useState<string | null>(null);

  const { data: requests = [] } = useQuery({
    queryKey: ["seat-swaps", teamId, today],
    queryFn: async () => {
      const { data } = await fromTable("seat_swap_requests").select("id, lineup_id, seat_number, user_id, note")
        .eq("team_id", teamId).eq("practice_date", today).eq("status", "open").order("created_at", { ascending: true });
      return (data as Request[] | null) ?? [];
    },
    refetchInterval: 60_000,
  });

  const members: SwapMember[] = useMemo(() => teamMembers.map((m) => ({
    user_id: m.user_id,
    name: nameOf(m),
    role: m.profile?.role ?? m.role ?? null,
    is_coxswain: m.profile?.is_coxswain ?? null,
  })), [teamMembers]);
  const names = useMemo(() => new Map(members.map((m) => [m.user_id, m.name])), [members]);

  if (requests.length === 0) return null;

  const act = async (id: string, fn: "fill_seat_swap" | "cancel_seat_swap", args: Record<string, unknown>) => {
    setBusy(id);
    const { data, error } = await callRpc<string>(fn, args);
    setBusy(null);
    const m = swapMessage(error ? null : data);
    toast({ title: m.text, variant: m.ok ? "default" : "destructive" });
    qc.invalidateQueries({ queryKey: ["seat-swaps", teamId] });
    qc.invalidateQueries({ queryKey: ["today-lineups-all", teamId] });
  };

  return (
    <section className="panel" aria-labelledby="seat-swap-heading">
      <div id="seat-swap-heading" className="label-caption">Open seats</div>
      <ul className="mt-3 space-y-4">
        {requests.map((r) => {
          const lineup = lineups.find((l) => l.id === r.lineup_id);
          const subs = subCandidates({
            members, lineups, attendance, awayIds, seatNumber: r.seat_number, requesterId: r.user_id,
          }).slice(0, 4);
          return (
            <li key={r.id} className="border-b border-border pb-3 last:border-0 last:pb-0">
              <div className="text-sm">
                <span className="font-medium">{names.get(r.user_id) ?? "An athlete"}</span>
                {" gave up "}{seatLabel(r.seat_number)}{lineup?.name ? ` in ${lineup.name}` : ""}.
              </div>
              {r.note && <div className="mt-0.5 text-xs text-muted-foreground">"{r.note}"</div>}
              {subs.length === 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">Everyone free is already in a boat. Edit the lineup to move someone.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {subs.map((s) => (
                    <Button key={s.user_id} size="sm" variant="outline" className="h-auto flex-col items-start px-3 py-1.5"
                      disabled={busy === r.id}
                      onClick={() => act(r.id, "fill_seat_swap", { _request_id: r.id, _sub_user_id: s.user_id })}>
                      <span className="text-sm">Put in {s.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">{s.why}</span>
                    </Button>
                  ))}
                </div>
              )}
              <Button variant="ghost" size="sm" className="mt-1 h-8 px-2 text-muted-foreground" disabled={busy === r.id}
                onClick={() => act(r.id, "cancel_seat_swap", { _request_id: r.id })}>
                Dismiss
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default SeatSwapPanel;
