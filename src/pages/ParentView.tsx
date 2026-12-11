import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2 } from "@/lib/icons";
import { callRpc } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import {
  byDay, cleanParentCode, dayLabel, parentCodeMessage, parseParentOverview, type AgendaItem, type ParentAthlete,
} from "../../supabase/functions/_shared/coach/parentView.ts";

const KIND_LABEL: Record<AgendaItem["kind"], string> = {
  practice: "Practice", event: "Team event", race: "Race", regatta: "Regatta",
};

/**
 * Parent view: a read-only schedule for a parent's own athlete. A parent
 * connects with a one-time code from the coach.
 */
const ParentView = () => {
  const qc = useQueryClient();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSignedIn(!!session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => sub.subscription.unsubscribe();
  }, []);

  const { data: athletes, isLoading, isError } = useQuery({
    queryKey: ["parent-overview"],
    queryFn: async () => {
      const { data, error } = await callRpc<unknown>("parent_overview");
      if (error) throw new Error(error.message);
      return parseParentOverview(data);
    },
    enabled: signedIn === true,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["parent-overview"] });

  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-8">
      <header className="mb-6">
        <div className="label-caption">CrewSync for parents</div>
        <h1 className="mt-1 text-2xl font-semibold text-foreground">Practices and races</h1>
      </header>

      {signedIn === null || (signedIn && isLoading) ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading</div>
      ) : !signedIn ? (
        <section className="panel space-y-3">
          <p className="text-sm text-foreground">
            Sign in, or create a free account, then enter the parent code your athlete's coach gave you.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link to="/auth?next=/parent">Sign in</Link></Button>
            <Button asChild variant="outline"><Link to="/auth/signup?next=/parent">Create an account</Link></Button>
          </div>
        </section>
      ) : isError ? (
        <p className="text-sm text-destructive">The schedule didn't load. Refresh the page to try again.</p>
      ) : (
        <div className="space-y-8">
          {(athletes ?? []).map((a) => <AthleteSchedule key={a.link_id} athlete={a} onLeft={refresh} />)}
          <CodeForm first={(athletes ?? []).length === 0} onLinked={refresh} />
        </div>
      )}
    </main>
  );
};

const AthleteSchedule = ({ athlete, onLeft }: { athlete: ParentAthlete; onLeft: () => void }) => {
  const [confirming, setConfirming] = useState(false);
  const days = byDay(athlete.items);

  const leave = async () => {
    await callRpc("leave_parent_access", { _link_id: athlete.link_id });
    onLeft();
  };

  return (
    <section aria-labelledby={`athlete-${athlete.link_id}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={`athlete-${athlete.link_id}`} className="text-lg font-semibold text-foreground">{athlete.athlete_name}</h2>
        <span className="text-xs text-muted-foreground">{athlete.team_name}</span>
      </div>
      {days.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing scheduled yet. Practices show here once the coach posts the lineup.</p>
      ) : (
        <ol className="mt-3 space-y-4">
          {days.map((d) => (
            <li key={d.date}>
              <div className={cn("text-xs font-medium uppercase tracking-wide",
                d.date === athlete.today ? "text-primary" : "text-muted-foreground")}>
                {dayLabel(d.date, athlete.today)}
              </div>
              <ul className="mt-1.5 space-y-1.5">
                {d.items.map((it, i) => (
                  <li key={i} className="flex gap-3 rounded-lg border border-border px-3 py-2">
                    <span className="w-16 shrink-0 text-sm tabular-nums text-muted-foreground">{it.time ?? KIND_LABEL[it.kind]}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{it.title}</span>
                      {it.detail && <span className="block text-xs text-muted-foreground">{it.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      <Button variant="ghost" size="sm" className="mt-3 h-8 px-2 text-muted-foreground" onClick={() => setConfirming(true)}>
        Stop following {athlete.athlete_name.split(" ")[0]}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop following {athlete.athlete_name}?</AlertDialogTitle>
            <AlertDialogDescription>You'll need a new code from the coach to see this schedule again.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep following</AlertDialogCancel>
            <AlertDialogAction onClick={leave}>Stop following</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

const CodeForm = ({ first, onLinked }: { first: boolean; onLinked: () => void }) => {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const code = cleanParentCode(value);

  const submit = async () => {
    if (!code || busy) return;
    setBusy(true);
    const { data, error } = await callRpc<string>("claim_parent_invite", { _code: code });
    setBusy(false);
    const m = parentCodeMessage(error ? null : data);
    setMsg(m);
    if (data === "linked") { setValue(""); onLinked(); }
  };

  return (
    <form className={first ? "panel space-y-3" : "border-t border-border pt-4"} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label htmlFor="parent-code" className="block text-sm text-foreground">
        {first ? "Enter the parent code from your athlete's coach." : "Have a code for another athlete?"}
      </label>
      <div className="flex gap-2">
        <Input id="parent-code" value={value} onChange={(e) => { setValue(e.target.value); setMsg(null); }}
          placeholder="ABCD-EFGH" autoComplete="one-time-code" autoCapitalize="characters" maxLength={12}
          className="h-11 w-40 text-center font-mono text-lg tracking-widest" />
        <Button type="submit" className="h-11" disabled={!code || busy}>Connect</Button>
      </div>
      {msg && <p className={msg.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"} role="status">{msg.text}</p>}
      {first && <p className="text-xs text-muted-foreground">Parents can see the schedule only. Nothing here can be changed.</p>}
    </form>
  );
};

export default ParentView;
