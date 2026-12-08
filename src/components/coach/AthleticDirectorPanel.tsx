import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Send } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  teamId: string;
}

/**
 * Invite an athletic director to the team and list current ADs.
 *
 * Invites go through the `invite-ad` edge function ({ team_id, email }), which
 * checks the caller is the head coach, upserts a pending
 * team_athletic_directors row and emails the accept link. The list reads
 * team_athletic_directors directly (RLS lets the owning / head coach read it).
 */
const AthleticDirectorPanel = ({ teamId }: Props) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");

  const { data: directors = [], isLoading } = useQuery({
    queryKey: ["team-athletic-directors", teamId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("team_athletic_directors")
        .select("id, invited_email, status, joined_at, created_at")
        .eq("team_id", teamId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!teamId,
  });

  const invite = useMutation({
    mutationFn: async (address: string) => {
      const { data, error } = await supabase.functions.invoke("invite-ad", {
        body: { team_id: teamId, email: address },
      });
      if (error) {
        // invite-ad returns { error } with a 500; surface that message
        // instead of the generic "non-2xx status code" one.
        let message = error.message;
        try {
          const ctx = (error as any).context;
          if (ctx && typeof ctx.json === "function") {
            const body = await ctx.json();
            if (body?.error) message = body.error;
          }
        } catch {
          /* keep the generic message */
        }
        throw new Error(message);
      }
      if ((data as any)?.error) throw new Error((data as any).error);
    },
    onSuccess: () => {
      toast({ title: "Invite sent", description: "They will get an email with a link to accept." });
      setEmail("");
      queryClient.invalidateQueries({ queryKey: ["team-athletic-directors", teamId] });
    },
    onError: (e: Error) => toast({ title: "Could not send invite", description: e.message, variant: "destructive" }),
  });

  const trimmed = email.trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="label-caption px-1">Invite an athletic director</h2>
        <p className="px-1 text-sm text-muted-foreground">
          Athletic directors get read-only, program-level access: roster, performance, attendance and
          season reports. They cannot see direct messages, wellness check-ins or individual coaching
          decisions. Only the head coach can send invites.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (validEmail) invite.mutate(trimmed);
          }}
        >
          <Input
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="ad@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 min-w-0 flex-1"
          />
          <Button type="submit" className="h-11 shrink-0 gap-1.5" disabled={!validEmail || invite.isPending}>
            {invite.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} strokeWidth={1.5} />}
            Invite
          </Button>
        </form>
      </section>

      <section className="space-y-2">
        <h2 className="label-caption px-1">Athletic directors</h2>
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : directors.length === 0 ? (
          <p className="px-1 py-2 text-sm text-muted-foreground">No athletic directors invited yet.</p>
        ) : (
          <div className="rounded-lg bg-surface-2 overflow-hidden">
            {directors.map((d, index) => {
              const accepted = d.status === "accepted";
              return (
                <div
                  key={d.id}
                  className={cn(
                    "flex h-12 items-center justify-between gap-3 px-4",
                    index !== directors.length - 1 && "border-b border-border"
                  )}
                >
                  <span className="truncate text-base text-foreground">{d.invited_email}</span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
                      accepted ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
                    )}
                  >
                    {accepted ? "Active" : "Pending"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default AthleticDirectorPanel;
