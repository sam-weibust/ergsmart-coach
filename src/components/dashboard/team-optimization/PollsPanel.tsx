import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BarChart3, Plus, X, Loader2 } from "@/lib/icons";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { callRpc, fromTable } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import {
  cleanPoll, tallyPoll, pollIsOpen, voteMessage, type PollVote,
} from "../../../../supabase/functions/_shared/coach/teamTools.ts";

interface MemberLike { user_id: string; profile?: { full_name?: string | null; username?: string | null } | null }
interface Poll { id: string; author_id: string; question: string; options: string[]; closes_at: string | null; created_at: string }
const nameOf = (m: MemberLike) => m.profile?.full_name?.trim() || m.profile?.username?.trim() || "Unnamed";

interface Props {
  teamId: string;
  teamMembers: MemberLike[];
  me: string;
  /** coaches and captains ask polls and see who hasn't answered */
  canAsk: boolean;
  isCoach: boolean;
  /** the coach screen uses plain panels, the athlete screen cards */
  look?: "panel" | "card";
}

/** Quick team polls: the last two weeks, newest first. Hidden for athletes when there are none. */
const PollsPanel = ({ teamId, teamMembers, me, canAsk, isCoach, look = "card" }: Props) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["team-polls", teamId],
    refetchInterval: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
      const { data: polls, error } = await fromTable("team_polls")
        .select("id, author_id, question, options, closes_at, created_at")
        .eq("team_id", teamId).gte("created_at", since).order("created_at", { ascending: false }).limit(5);
      if (error) return { polls: [] as Poll[], votes: [] as (PollVote & { poll_id: string })[] };
      const list = (polls as Poll[] | null) ?? [];
      if (list.length === 0) return { polls: list, votes: [] };
      const { data: votes } = await fromTable("team_poll_votes").select("poll_id, user_id, choice").in("poll_id", list.map((p) => p.id));
      return { polls: list, votes: (votes as (PollVote & { poll_id: string })[] | null) ?? [] };
    },
  });
  const polls = data?.polls ?? [];
  const roster = useMemo(() => teamMembers.map((m) => ({ user_id: m.user_id, name: nameOf(m) })), [teamMembers]);

  if (!canAsk && polls.length === 0) return null;

  const refresh = () => qc.invalidateQueries({ queryKey: ["team-polls", teamId] });

  const ask = async () => {
    const clean = cleanPoll(question, options);
    if ("error" in clean) { toast({ title: clean.error, variant: "destructive" }); return; }
    setBusy("ask");
    const { error } = await fromTable("team_polls").insert({ team_id: teamId, author_id: me, ...clean });
    setBusy(null);
    if (error) { toast({ title: "The poll didn't post", description: error.message, variant: "destructive" }); return; }
    setAsking(false); setQuestion(""); setOptions(["", ""]);
    refresh();
  };

  const vote = async (poll: Poll, choice: number) => {
    setBusy(poll.id);
    const { data: r, error } = await callRpc<string>("vote_in_poll", { _poll_id: poll.id, _choice: choice });
    setBusy(null);
    const m = voteMessage(error ? null : r);
    if (!m.ok) toast({ title: m.text, variant: "destructive" });
    refresh();
  };

  const close = async (poll: Poll) => {
    setBusy(poll.id);
    const { error } = await (supabase as any).from("team_polls").update({ closes_at: new Date().toISOString() }).eq("id", poll.id);
    setBusy(null);
    if (error) toast({ title: "The poll didn't close", description: error.message, variant: "destructive" });
    refresh();
  };

  const body = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className={cn(look === "panel" ? "label-caption" : "text-sm font-semibold", "flex items-center gap-2")}>
          <BarChart3 className="h-4 w-4 text-primary" />Team polls
        </p>
        {canAsk && !asking && (
          <Button size="sm" variant="outline" className="h-8" onClick={() => setAsking(true)}><Plus className="mr-1 h-3.5 w-3.5" />Ask the team</Button>
        )}
      </div>

      {asking && (
        <form className="space-y-2 rounded-lg border border-border p-3" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200}
            placeholder="Question, like Saturday row: 7 or 8 AM?" aria-label="Poll question" />
          {options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <Input value={o} maxLength={80} placeholder={`Answer ${i + 1}`} aria-label={`Answer ${i + 1}`}
                onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
              {options.length > 2 && (
                <Button type="button" size="icon" variant="ghost" aria-label={`Remove answer ${i + 1}`}
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {options.length < 6 && <Button type="button" size="sm" variant="ghost" onClick={() => setOptions([...options, ""])}>Add an answer</Button>}
            <div className="flex-1" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={busy === "ask"}>
              {busy === "ask" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Post poll
            </Button>
          </div>
        </form>
      )}

      {polls.length === 0 && !asking && <p className="text-sm text-muted-foreground">No polls in the last two weeks.</p>}

      {polls.map((poll) => {
        const votes = (data?.votes ?? []).filter((v) => v.poll_id === poll.id);
        const t = tallyPoll(poll.options, votes, roster, me);
        const open = pollIsOpen(poll.closes_at);
        const canClose = open && (poll.author_id === me || isCoach);
        return (
          <div key={poll.id} className="rounded-lg border border-border p-3 space-y-2" data-testid="poll">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium">{poll.question}</p>
              {!open && <span className="shrink-0 text-xs text-muted-foreground">Closed</span>}
            </div>
            <div className="space-y-1.5">
              {(poll.options ?? []).map((opt, i) => {
                const pct = t.total ? Math.round((t.counts[i] / t.total) * 100) : 0;
                return (
                  <button key={i} type="button" disabled={!open || busy === poll.id} onClick={() => vote(poll, i)}
                    aria-pressed={t.mine === i}
                    className={cn("relative flex w-full items-center justify-between overflow-hidden rounded-md border px-3 py-2 text-left text-sm",
                      t.mine === i ? "border-primary" : "border-border", open && "hover:bg-muted/50")}>
                    <span className="absolute inset-y-0 left-0 bg-primary/10" style={{ width: `${pct}%` }} aria-hidden />
                    <span className="relative">{opt}{t.mine === i ? " (your vote)" : ""}</span>
                    <span className="relative tabular-nums text-muted-foreground">{t.counts[i]}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {t.total} of {roster.length} answered
                {canAsk && t.waiting.length > 0 && t.waiting.length <= 12 ? `. Not answered: ${t.waiting.join(", ")}` : ""}
              </span>
              {canClose && <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" disabled={busy === poll.id} onClick={() => close(poll)}>Close poll</Button>}
            </div>
          </div>
        );
      })}
    </div>
  );

  return look === "panel"
    ? <section className="panel" data-testid="polls-panel">{body}</section>
    : <Card className="p-4" data-testid="polls-panel">{body}</Card>;
};

export default PollsPanel;
