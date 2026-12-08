import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

/**
 * Shared athlete-shell UI: grouped row lists and the full-screen sub-view
 * sheet with a Back button. Same pattern as the coach Team list (h-12 rows,
 * thin dividers, 16px chevron) so both apps read as one system.
 */

export type RowItem = { id: string; label: string; detail?: string };

export function RowGroup({
  title, rows, onOpen,
}: {
  title?: string;
  rows: RowItem[];
  onOpen: (id: string) => void;
}) {
  return (
    <section className="space-y-2">
      {title && <h2 className="label-caption px-1">{title}</h2>}
      <div className="overflow-hidden rounded-lg bg-surface-2">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onOpen(row.id)}
            className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-border px-4 py-2 text-left last:border-b-0 transition-colors hover:bg-surface-3 active:bg-surface-3"
          >
            <span className="min-w-0">
              <span className="block text-base text-foreground">{row.label}</span>
              {row.detail && <span className="block truncate text-sm text-muted-foreground">{row.detail}</span>}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function SubViewSheet({
  open, title, onClose, children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl [&>button]:hidden"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
          <Button variant="ghost" size="sm" className="-ml-1 gap-1" onClick={onClose}>
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            Back
          </Button>
          <SheetTitle className="text-base font-semibold">{title}</SheetTitle>
        </div>
        <div
          className="flex-1 overflow-y-auto p-4"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)" }}
        >
          {open && children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
