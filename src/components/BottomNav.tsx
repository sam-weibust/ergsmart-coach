import type { ElementType } from "react";
import { cn } from "@/lib/utils";

/**
 * Bottom tab bar shared by the coach and athlete apps.
 *
 * Active tab: full-brightness label, accent icon, 2px accent line above it.
 * Inactive: tertiary text (>= 4.5:1 on surface-2). Colors come only from the
 * design tokens, never from the team brand color, which can be dark enough to
 * disappear on the dark nav (the old bug: a navy team color on surface-2 was 1.05:1).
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
              {isActive && <span aria-hidden className="absolute left-1/2 top-0 h-[2px] w-8 -translate-x-1/2 bg-primary" />}
              <Icon
                className={cn("h-5 w-5", isActive ? "text-primary" : "text-subtle")}
                strokeWidth={isActive ? 2 : 1.5}
              />
              <span
                className={cn(
                  "max-w-full truncate px-0.5 text-xs leading-none",
                  isActive ? "font-semibold text-foreground" : "font-medium text-subtle",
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
