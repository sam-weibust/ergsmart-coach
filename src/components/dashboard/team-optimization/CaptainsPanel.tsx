import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Crown, X } from "@/lib/icons";
import { useToast } from "@/hooks/use-toast";
import { fromTable } from "@/lib/rpc";

interface MemberLike { user_id: string; profile?: { full_name?: string | null; username?: string | null } | null }
const nameOf = (m?: MemberLike) => m?.profile?.full_name?.trim() || m?.profile?.username?.trim() || "Unnamed";

export const useCaptains = (teamId: string) => useQuery({
  queryKey: ["team-captains", teamId],
  queryFn: async () => {
    const { data, error } = await fromTable("team_captains").select("user_id").eq("team_id", teamId);
    return error ? [] : ((data as { user_id: string }[] | null) ?? []).map((r) => r.user_id);
  },
  staleTime: 60_000,
});

/** Coach Today: name captains. They can run check-in, take attendance, pin posts and ask polls. */
const CaptainsPanel = ({ teamId, teamMembers, coachId }: { teamId: string; teamMembers: MemberLike[]; coachId: string }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: captains = [] } = useCaptains(teamId);
  const [busy, setBusy] = useState(false);
  const byId = new Map(teamMembers.map((m) => [m.user_id, m]));
  const current = captains.filter((id) => byId.has(id));
  const others = teamMembers.filter((m) => !captains.includes(m.user_id))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  const change = async (userId: string, add: boolean) => {
    setBusy(true);
    const { error } = add
      ? await fromTable("team_captains").insert({ team_id: teamId, user_id: userId, added_by: coachId })
      : await fromTable("team_captains").delete().eq("team_id", teamId).eq("user_id", userId);
    setBusy(false);
    if (error) toast({ title: "That didn't save", description: error.message, variant: "destructive" });
    qc.invalidateQueries({ queryKey: ["team-captains", teamId] });
  };

  return (
    <section className="panel space-y-2" data-testid="captains-panel">
      <p className="label-caption flex items-center gap-2"><Crown className="h-4 w-4 text-primary" />Captains</p>
      <p className="text-xs text-muted-foreground">
        Captains can run the boathouse check-in, take attendance, pin board posts and ask the team a poll.
      </p>
      <div className="flex flex-wrap gap-2">
        {current.length === 0 && <span className="text-sm text-muted-foreground">No captains yet.</span>}
        {current.map((id) => (
          <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-sm">
            {nameOf(byId.get(id))}
            <Button size="icon" variant="ghost" className="h-6 w-6" disabled={busy}
              aria-label={`Remove ${nameOf(byId.get(id))} as captain`} onClick={() => change(id, false)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </span>
        ))}
      </div>
      {others.length > 0 && (
        <Select value="" onValueChange={(v) => change(v, true)} disabled={busy}>
          <SelectTrigger className="h-9 w-56 text-sm" aria-label="Add a captain"><SelectValue placeholder="Add a captain" /></SelectTrigger>
          <SelectContent>
            {others.map((m) => <SelectItem key={m.user_id} value={m.user_id}>{nameOf(m)}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </section>
  );
};

export default CaptainsPanel;
