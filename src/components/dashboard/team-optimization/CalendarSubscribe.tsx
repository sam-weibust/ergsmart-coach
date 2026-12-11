import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SUPABASE_URL } from "@/config/supabase";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { CalendarDays, Copy, RefreshCw } from "@/lib/icons";
import { feedUrls, isFeedToken } from "../../../../supabase/functions/_shared/coach/ics.ts";

interface Props {
  teamId: string;
  isCoach: boolean;
}

function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * "Add practices to my calendar": a live subscribe link for the team's
 * practices and events. Phone calendars keep it up to date on their own.
 * Hidden until the team_calendar_feeds table exists.
 */
const CalendarSubscribe = ({ teamId, isCoach }: Props) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = ["team-calendar-feed", teamId];

  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("team_calendar_feeds").select("token").eq("team_id", teamId).maybeSingle();
      if (error) return { available: false, token: null as string | null };
      return { available: true, token: (data?.token as string) ?? null };
    },
  });

  const save = useMutation({
    mutationFn: async (mode: "create" | "rotate") => {
      const table = (supabase as any).from("team_calendar_feeds");
      const { error } = mode === "create"
        ? await table.insert({ team_id: teamId })
        : await table.update({ token: newToken(), rotated_at: new Date().toISOString() }).eq("team_id", teamId);
      if (error) throw error;
      return mode;
    },
    onSuccess: (mode) => {
      queryClient.invalidateQueries({ queryKey: key });
      if (mode === "rotate") toast({ title: "New link made", description: "Old calendar links stop updating. Share the new one with your team." });
    },
    onError: (e: Error) => toast({ title: "Couldn't save the calendar link", description: e.message, variant: "destructive" }),
  });

  if (isLoading || !data?.available) return null;
  const token = isFeedToken(data.token) ? data.token : null;

  if (!token) {
    if (!isCoach) return null;
    return (
      <section className="panel flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="label-caption">Phone calendars</div>
          <p className="mt-1 text-sm text-muted-foreground">
            Give athletes and parents a link that puts practices and races in their own calendar and stays up to date.
          </p>
        </div>
        <Button size="sm" onClick={() => save.mutate("create")} disabled={save.isPending}>
          Turn on calendar link
        </Button>
      </section>
    );
  }

  const urls = feedUrls(SUPABASE_URL, token);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(urls.https);
      toast({ title: "Link copied", description: "In Google Calendar, add it under Other calendars, From URL." });
    } catch {
      toast({ title: "Couldn't copy", description: urls.https });
    }
  };

  return (
    <section className="panel space-y-3">
      <div>
        <div className="label-caption">Phone calendars</div>
        <p className="mt-1 text-sm text-muted-foreground">
          Practices and races go into your phone's calendar and update when plans change.
          {isCoach ? " Share the link with parents too." : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="gap-1.5" asChild>
          <a href={urls.webcal}><CalendarDays size={16} strokeWidth={1.5} />Add to my calendar</a>
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={copy}>
          <Copy size={16} strokeWidth={1.5} />Copy link
        </Button>
        {isCoach && (
          <Button
            size="sm" variant="ghost" className="gap-1.5 text-muted-foreground"
            onClick={() => {
              if (window.confirm("Make a new link? Calendars using the old link will stop updating.")) save.mutate("rotate");
            }}
            disabled={save.isPending}
          >
            <RefreshCw size={16} strokeWidth={1.5} />New link
          </Button>
        )}
      </div>
    </section>
  );
};

export default CalendarSubscribe;
