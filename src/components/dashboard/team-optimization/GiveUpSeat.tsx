import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { callRpc, fromTable } from "@/lib/rpc";
import { swapMessage } from "../../../../supabase/functions/_shared/coach/seatSwap.ts";

interface Props {
  teamId: string;
  lineupId: string;
  userId: string;
}

interface OpenRequest { id: string; note: string | null }

/** Under an athlete's own boat: give up the seat, or take it back. */
const GiveUpSeat = ({ teamId, lineupId, userId }: Props) => {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const key = ["my-seat-swap", lineupId, userId];

  const { data: open } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data } = await fromTable("seat_swap_requests").select("id, note")
        .eq("lineup_id", lineupId).eq("user_id", userId).eq("status", "open").maybeSingle();
      return (data as OpenRequest | null) ?? null;
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["seat-swaps", teamId] });
  };

  const giveUp = async () => {
    setBusy(true);
    const { data, error } = await callRpc<string>("request_seat_swap", { _lineup_id: lineupId, _note: note.trim() || null });
    setBusy(false);
    setMsg(swapMessage(error ? null : data));
    if (data === "requested" || data === "already") { setAsking(false); setNote(""); refresh(); }
  };

  const takeBack = async () => {
    if (!open) return;
    setBusy(true);
    const { data, error } = await callRpc<string>("cancel_seat_swap", { _request_id: open.id });
    setBusy(false);
    setMsg(swapMessage(error ? null : data));
    refresh();
  };

  if (open) {
    return (
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning/10 px-3 py-2 text-sm">
        <span>You gave up your seat. Your coach will find a sub.</span>
        <Button variant="ghost" size="sm" className="h-8" disabled={busy} onClick={takeBack}>Take it back</Button>
      </div>
    );
  }

  return (
    <div className="mt-2">
      {!asking ? (
        <Button variant="ghost" size="sm" className="h-8 px-2 text-muted-foreground" onClick={() => { setAsking(true); setMsg(null); }}>
          Can't make it? Give up your seat
        </Button>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); giveUp(); }}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200}
            placeholder="Reason for your coach (optional)" aria-label="Reason for your coach" className="h-9" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="outline" disabled={busy}>Give up my seat</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>Keep it</Button>
          </div>
        </form>
      )}
      {msg && <p className={msg.ok ? "mt-1 text-xs text-muted-foreground" : "mt-1 text-xs text-destructive"} role="status">{msg.text}</p>}
    </div>
  );
};

export default GiveUpSeat;
