import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Crown, Loader2 } from "@/lib/icons";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { supabase } from "@/integrations/supabase/client";
import { callRpc } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { attendanceMessage } from "../../../../supabase/functions/_shared/coach/teamTools.ts";

interface MemberLike { user_id: string; profile?: { full_name?: string | null; username?: string | null } | null }
const nameOf = (m: MemberLike) => m.profile?.full_name?.trim() || m.profile?.username?.trim() || "Unnamed";

/** Athlete Today, for captains only: open the check-in screen, or take attendance by hand. */
const CaptainTools = ({ teamId, teamMembers, today }: { teamId: string; teamMembers: MemberLike[]; today: string }) => {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["captain-attendance", teamId, today],
    enabled: open,
    queryFn: async () => {
      const { data } = await (supabase as any).from("attendance").select("user_id, status, arrived_at").eq("team_id", teamId).eq("date", today);
      return (data ?? []) as { user_id: string; status: string; arrived_at?: string | null }[];
    },
  });
  const byUser = new Map(rows.map((r) => [r.user_id, r]));
  const sorted = [...teamMembers].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  const mark = async (m: MemberLike, status: "present" | "absent") => {
    setBusy(m.user_id);
    const { data, error } = await callRpc<string>("captain_mark_attendance", { _team_id: teamId, _user_id: m.user_id, _status: status });
    setBusy(null);
    setMsg(attendanceMessage(error ? null : data, nameOf(m), status));
    qc.invalidateQueries({ queryKey: ["captain-attendance", teamId, today] });
    qc.invalidateQueries({ queryKey: ["today-attendance-team", teamId, today] });
  };

  return (
    <Card className="border-primary/30" data-testid="captain-tools">
      <CardContent className="pt-4 pb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold flex items-center gap-2"><Crown className="h-4 w-4 text-primary" />Captain tools</p>
          <Button asChild size="sm" variant="outline">
            <Link to={`/checkin/${teamId}?from=athlete`}>Open check-in screen</Link>
          </Button>
        </div>
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger asChild>
            <Button size="sm" variant="ghost" className="h-8 px-2 text-xs">{open ? "Hide attendance" : "Take attendance"}</Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 divide-y divide-border">
              {sorted.map((m) => {
                const st = byUser.get(m.user_id)?.status;
                return (
                  <li key={m.user_id} className="flex items-center gap-2 py-1.5">
                    <span className="flex-1 truncate text-sm">{nameOf(m)}</span>
                    {busy === m.user_id && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                    <Button size="sm" variant={st === "present" ? "default" : "outline"} className="h-7 px-2 text-xs"
                      disabled={!!busy} onClick={() => mark(m, "present")} aria-label={`${nameOf(m)} is here`}>Here</Button>
                    <Button size="sm" variant={st === "absent" ? "destructive" : "outline"} className="h-7 px-2 text-xs"
                      disabled={!!busy} onClick={() => mark(m, "absent")} aria-label={`${nameOf(m)} is not here`}>Not here</Button>
                  </li>
                );
              })}
            </ul>
          </CollapsibleContent>
        </Collapsible>
        {msg && <p role="status" className={cn("text-xs", msg.ok ? "text-success" : "text-destructive")}>{msg.text}</p>}
      </CardContent>
    </Card>
  );
};

export default CaptainTools;
