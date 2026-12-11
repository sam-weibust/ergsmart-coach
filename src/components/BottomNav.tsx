import type { ElementType } from "react";
import { cn } from "@/lib/utils";

/**
 * Bottom tab bar shared by the coach and athlete apps.
 *
 * White bar with a hairline on top. Active tab: the icon switches to its
 * filled cut and turns navy, with a navy label (the iOS / Strava convention,
 * so the state reads from the shape, not only the color). Inactive: regular
 * icon in tertiary grey (5.3:1 on white). Colors come only from the design
 * tokens, never from the team brand color.
 *
 * The bar is 64px (h-16) plus the bottom safe area; screens put
 * BOTTOM_NAV_CLEARANCE of bottom padding under their content.
 */
export const BOTTOM_NAV_CLEARANCE = "calc(4rem + env(safe-area-inset-bottom, 0px))";

export interface BottomNavTab<T extends string> {
  id: T;
  label: string;
  icon: ElementType;
}

export function BottomNav<T extends string>({
  tabs, active, onSelect,
}: {
  tabs: BottomNavTab<T>[];
  active: T;
  onSelect: (id: T) => void;
}) {
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-surface-1"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex h-16 max-w-2xl items-stretch justify-around px-1">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              aria-current={isActive ? "page" : undefined}
              data-tour-id={`tour-tab-${tab.id}`}
              className="relative flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon
                className={cn("h-6 w-6", isActive ? "text-primary" : "text-subtle")}
                weight={isActive ? "fill" : "regular"}
              />
              <span
                className={cn(
                  "max-w-full truncate px-0.5 text-xs leading-none",
                  isActive ? "font-semibold text-primary" : "font-medium text-subtle",
                )}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
