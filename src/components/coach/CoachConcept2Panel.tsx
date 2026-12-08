import { useState } from "react";
import { ChevronRight } from "lucide-react";
import Concept2Section from "@/components/dashboard/Concept2Section";
import { cn } from "@/lib/utils";

interface Props {
  onNavigate: (section: string) => void;
}

/**
 * Team > Erg > Concept2.
 *
 * Concept2 is connected per athlete: each athlete links their own logbook in
 * their Settings. Synced workouts land in erg_workouts, which the team
 * analytics in Team Overview and Multi-Season Analytics read. The coach's own
 * logbook connection is optional and tucked behind a row, since most coaches
 * don't erg with the team.
 */
const CoachConcept2Panel = ({ onNavigate }: Props) => {
  const [showOwn, setShowOwn] = useState(false);

  const links = [
    { key: "overview", label: "Team Overview" },
    { key: "season_analytics", label: "Multi-Season Analytics" },
    { key: "erg_scores", label: "Erg Results" },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-3 px-1">
        <h2 className="label-caption">How Concept2 sync works</h2>
        <p className="text-sm text-foreground">
          Athletes connect their own Concept2 Logbook from Settings in their CrewSync app. Once
          connected, their past logbook workouts import into CrewSync, and Sync Now pulls in new
          ones any time.
        </p>
        <p className="text-sm text-muted-foreground">
          Synced workouts feed the team analytics in Team Overview and Multi-Season Analytics. Test
          pieces and assignment results you want on the Team Leaderboard go in Erg Results or Erg
          Assignments.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="label-caption px-1">See synced results</h2>
        <div className="rounded-lg bg-surface-2 overflow-hidden">
          {links.map((l, index) => (
            <button
              key={l.key}
              type="button"
              onClick={() => onNavigate(l.key)}
              className={cn(
                "flex h-12 w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-surface-3 active:bg-surface-3",
                index !== links.length - 1 && "border-b border-border"
              )}
            >
              <span className="truncate text-base text-foreground">{l.label}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="label-caption px-1">Your own logbook</h2>
        <div className="rounded-lg bg-surface-2 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOwn((v) => !v)}
            className="flex h-12 w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-surface-3 active:bg-surface-3"
          >
            <span className="truncate text-base text-foreground">Connect my Concept2 (optional)</span>
            <ChevronRight
              className={cn("h-4 w-4 shrink-0 text-subtle transition-transform duration-fast", showOwn && "rotate-90")}
              strokeWidth={1.5}
            />
          </button>
        </div>
        {showOwn && <Concept2Section />}
      </section>
    </div>
  );
};

export default CoachConcept2Panel;
