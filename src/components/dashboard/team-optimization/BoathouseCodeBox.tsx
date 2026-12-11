import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "@/lib/icons";
import { callRpc } from "@/lib/rpc";
import { cleanCode, resultMessage } from "@/lib/checkin";
import { cn } from "@/lib/utils";

interface Props {
  teamId: string;
  onCheckedIn: () => void;
}

/** "At the boathouse?" Type the code from the check-in screen. */
const BoathouseCodeBox = ({ teamId, onCheckedIn }: Props) => {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const clean = cleanCode(code);

  const submit = async () => {
    if (!clean || busy) return;
    setBusy(true);
    const { data, error } = await callRpc<string>("check_in_with_code", { _team_id: teamId, _code: clean });
    setBusy(false);
    const m = resultMessage(error ? null : data);
    setMsg(m);
    if (data === "checked_in" || data === "already") { setCode(""); onCheckedIn(); }
  };

  return (
    <form className="mt-4 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label htmlFor={`boathouse-code-${teamId}`} className="text-xs text-muted-foreground">
        At the boathouse? Type the code on the check-in screen.
      </label>
      <div className="mt-1.5 flex gap-2">
        <Input id={`boathouse-code-${teamId}`} value={code} onChange={(e) => { setCode(e.target.value); setMsg(null); }}
          inputMode="numeric" autoComplete="one-time-code" maxLength={9} placeholder="0000"
          className="h-10 w-28 text-center text-lg tracking-[0.3em]" />
        <Button type="submit" variant="outline" className="h-10" disabled={!clean || busy}>
          {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Check in
        </Button>
      </div>
      {msg && <p role="status" className={cn("mt-1.5 text-xs", msg.ok ? "text-success" : "text-destructive")}>{msg.text}</p>}
    </form>
  );
};

export default BoathouseCodeBox;
