import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Copy, Loader2 } from "@/lib/icons";
import { callRpc } from "@/lib/rpc";
import { parentInviteNote } from "../../../../supabase/functions/_shared/coach/parentView.ts";

interface Props {
  contactId: string;
  parentName: string;
  athleteName: string;
}

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "in two weeks" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

/** Coach gets a one-time parent view code to pass on. Nothing is sent from the app. */
const ParentCodeButton = ({ contactId, parentName, athleteName }: Props) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<{ code: string; expires_at: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const show = async () => {
    setOpen(true); setBusy(true); setError(null); setCopied(false);
    const { data, error: err } = await callRpc<{ code: string; expires_at: string }>("parent_invite_code", { _contact_id: contactId });
    setBusy(false);
    if (err || !data) { setError("Couldn't make a code. Try again."); return; }
    setInvite(data);
  };

  const pretty = invite ? `${invite.code.slice(0, 4)}-${invite.code.slice(4)}` : "";
  const note = invite
    ? parentInviteNote(parentName, athleteName, pretty, `${window.location.origin}/parent`, shortDate(invite.expires_at))
    : "";

  const copy = async () => {
    try { await navigator.clipboard.writeText(note); setCopied(true); } catch { setCopied(false); }
  };

  return (
    <>
      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={show}>Parent view code</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Parent view for {parentName}</DialogTitle>
            <DialogDescription>
              {parentName} can see {athleteName}'s practices, races and team events, read-only. Send them this code yourself.
            </DialogDescription>
          </DialogHeader>
          {busy ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Making a code</div>
          ) : error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : invite && (
            <div className="space-y-3">
              <div className="rounded-lg bg-muted py-4 text-center font-mono text-3xl tracking-[0.2em] text-foreground">{pretty}</div>
              <p className="rounded-md border border-border p-3 text-sm text-foreground">{note}</p>
              <p className="text-xs text-muted-foreground">The code works once. Removing this parent contact ends their access.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            <Button onClick={copy} disabled={!invite || busy} className="gap-1.5">
              <Copy className="h-4 w-4" />{copied ? "Copied" : "Copy message"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ParentCodeButton;
