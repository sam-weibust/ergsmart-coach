import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MapPin, Search, Settings, Wind } from "@/lib/icons";
import { fromTable } from "@/lib/rpc";
import { localToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { localClock, timeToMinutes } from "../../../../supabase/functions/_shared/coach/time.ts";
import { practiceStartMinutes } from "../../../../supabase/functions/_shared/coach/noShow.ts";
import {
  evaluateConditions, forecastUrl, geocodeUrl, limitsFrom, parseForecast, parsePlaces, practiceWindow,
  STATUS_LABEL, validLatLon, type ConditionStatus, type Place,
} from "../../../../supabase/functions/_shared/coach/conditions.ts";

interface LineupLike { published_at?: string | null; practice_start_time?: string | null }

interface Props {
  teamId: string;
  /** today's lineups; the earliest published start sets the practice window */
  lineups: LineupLike[];
  /** coaches change the settings and log the water temperature */
  canEdit: boolean;
}

interface SettingsRow {
  place_name: string | null;
  latitude: number | null;
  longitude: number | null;
  max_wind_mph: number | string;
  max_gust_mph: number | string;
  min_water_temp_f: number | string | null;
  stop_for_lightning: boolean;
  practice_hours: number | string;
}

const deviceZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York"; }
  catch { return "America/New_York"; }
};

const TONE: Record<ConditionStatus, string> = {
  go: "bg-success/15 text-success",
  caution: "bg-warning/15 text-warning",
  no_go: "bg-destructive/15 text-destructive",
  unknown: "bg-muted text-muted-foreground",
};

/** Go, caution or no-go for today's practice, from the forecast and the coach's limits. */
const ConditionsPanel = ({ teamId, lineups, canEdit }: Props) => {
  const today = localToday();
  const [now, setNow] = useState(() => new Date());
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5 * 60_000);
    return () => clearInterval(t);
  }, []);

  const { data: settings, isLoading } = useQuery({
    queryKey: ["team-conditions", teamId],
    queryFn: async () => {
      const { data, error } = await fromTable("team_conditions").select("*").eq("team_id", teamId).maybeSingle();
      if (error) throw new Error(error.message);
      return (data as SettingsRow | null) ?? null;
    },
    staleTime: 5 * 60_000,
  });

  const { data: water } = useQuery({
    queryKey: ["team-water-temp", teamId, today],
    queryFn: async () => {
      const { data } = await fromTable("team_water_temps").select("temp_f").eq("team_id", teamId).eq("date", today).maybeSingle();
      const t = Number((data as { temp_f?: number | string } | null)?.temp_f);
      return Number.isFinite(t) ? t : null;
    },
    staleTime: 5 * 60_000,
  });

  const lat = settings?.latitude ?? null;
  const lon = settings?.longitude ?? null;
  const located = validLatLon(lat, lon);

  const { data: hours, isLoading: forecastLoading, isError: forecastFailed } = useQuery({
    queryKey: ["boathouse-forecast", lat, lon],
    queryFn: async () => {
      const res = await fetch(forecastUrl(lat as number, lon as number));
      if (!res.ok) throw new Error(`forecast ${res.status}`);
      return parseForecast(await res.json());
    },
    enabled: located,
    staleTime: 20 * 60_000,
    retry: 1,
  });

  const limits = useMemo(() => limitsFrom(settings as unknown as Record<string, unknown> | null), [settings]);
  const result = useMemo(() => {
    if (!hours) return null;
    const start = practiceStartMinutes(lineups, timeToMinutes);
    const clock = localClock(now, deviceZone());
    return evaluateConditions({
      hours,
      window: practiceWindow(today, start, clock.minutes, limits.practice_hours),
      limits,
      waterTempF: water ?? null,
    });
  }, [hours, lineups, now, today, limits, water]);

  if (isLoading) return null;
  if (!located && !canEdit) return null;

  return (
    <section className="panel" aria-labelledby={`conditions-${teamId}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div id={`conditions-${teamId}`} className="label-caption">Go or no-go</div>
          {located && result && (
            <div className="mt-1 text-xs text-muted-foreground">
              For {result.window.label}{settings?.place_name ? ` near ${settings.place_name.split(",")[0]}` : ""}
            </div>
          )}
        </div>
        {canEdit && (
          <Button variant="ghost" size="sm" className="h-9 gap-1.5" onClick={() => setEditing(true)}>
            <Settings className="h-4 w-4" />
            Limits
          </Button>
        )}
      </div>

      {!located ? (
        <div className="mt-3 text-sm text-muted-foreground">
          Set where your boathouse is to see go or no-go for practice from the forecast.
          <div className="mt-3">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditing(true)}>
              <MapPin className="h-4 w-4" />
              Set boathouse location
            </Button>
          </div>
        </div>
      ) : forecastLoading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking the forecast
        </div>
      ) : forecastFailed || !result ? (
        <p className="mt-3 text-sm text-muted-foreground">The forecast didn't load. Check the water yourself before launching.</p>
      ) : (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className={cn("rounded-md px-2.5 py-1 text-sm font-semibold", TONE[result.status])}>
              {STATUS_LABEL[result.status]}
            </span>
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Wind className="h-4 w-4" />
              {result.peakWind !== null ? `${Math.round(result.peakWind)} mph` : "–"}
              {result.peakGust !== null ? `, gusts ${Math.round(result.peakGust)}` : ""}
              {result.airTemp !== null ? ` · ${Math.round(result.airTemp)}°F air` : ""}
              {water != null ? ` · ${Math.round(water)}°F water` : ""}
            </span>
          </div>
          {result.reasons.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {result.reasons.map((r) => (
                <li key={r.text} className={r.level === "no_go" ? "text-destructive" : "text-foreground"}>{r.text}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            From the Open-Meteo forecast. The coach on the dock makes the call.
          </p>
          {canEdit && <WaterTempForm teamId={teamId} date={today} current={water ?? null} />}
        </div>
      )}

      {canEdit && (
        <ConditionsSettings teamId={teamId} open={editing} onOpenChange={setEditing} settings={settings ?? null} />
      )}
    </section>
  );
};

/** Coach logs today's water temperature from the dock. */
const WaterTempForm = ({ teamId, date, current }: { teamId: string; date: string; current: number | null }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 28 && n <= 100;

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await fromTable("team_water_temps").upsert(
      { team_id: teamId, date, temp_f: Math.round(n * 10) / 10, recorded_by: auth.user?.id, recorded_at: new Date().toISOString() },
      { onConflict: "team_id,date" },
    );
    setBusy(false);
    if (error) { toast({ title: "Couldn't save the water temperature", description: error.message, variant: "destructive" }); return; }
    setValue("");
    qc.invalidateQueries({ queryKey: ["team-water-temp", teamId, date] });
  };

  return (
    <form className="mt-3 flex items-end gap-2 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div>
        <Label htmlFor={`water-${teamId}`} className="text-xs text-muted-foreground">
          {current === null ? "Water temperature today (°F)" : "Update water temperature (°F)"}
        </Label>
        <Input id={`water-${teamId}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)}
          placeholder={current === null ? "e.g. 48" : String(current)} className="mt-1 h-9 w-28" />
      </div>
      <Button type="submit" variant="outline" size="sm" className="h-9" disabled={!valid || busy}>Save</Button>
    </form>
  );
};

/** Boathouse location and the team's limits. */
const ConditionsSettings = ({
  teamId, open, onOpenChange, settings,
}: { teamId: string; open: boolean; onOpenChange: (o: boolean) => void; settings: SettingsRow | null }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const base = limitsFrom(settings as unknown as Record<string, unknown> | null);
  const [place, setPlace] = useState<Place | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [wind, setWind] = useState(String(base.max_wind_mph));
  const [gust, setGust] = useState(String(base.max_gust_mph));
  const [waterMin, setWaterMin] = useState(base.min_water_temp_f === null ? "" : String(base.min_water_temp_f));
  const [lightning, setLightning] = useState(base.stop_for_lightning);
  const [length, setLength] = useState(String(base.practice_hours));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const b = limitsFrom(settings as unknown as Record<string, unknown> | null);
    setPlace(settings && validLatLon(settings.latitude, settings.longitude)
      ? { name: settings.place_name ?? "Saved location", latitude: settings.latitude as number, longitude: settings.longitude as number }
      : null);
    setWind(String(b.max_wind_mph)); setGust(String(b.max_gust_mph));
    setWaterMin(b.min_water_temp_f === null ? "" : String(b.min_water_temp_f));
    setLightning(b.stop_for_lightning); setLength(String(b.practice_hours));
    setQuery(""); setResults(null);
  }, [open, settings]);

  const search = async () => {
    if (query.trim().length < 2 || searching) return;
    setSearching(true);
    try {
      const res = await fetch(geocodeUrl(query));
      setResults(res.ok ? parsePlaces(await res.json()) : []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const num = (s: string, lo: number, hi: number) => {
    const n = Number(s);
    return s.trim() !== "" && Number.isFinite(n) && n >= lo && n <= hi ? n : null;
  };
  const windN = num(wind, 1, 60), gustN = num(gust, 1, 80), lengthN = num(length, 0.5, 6);
  const waterN = waterMin.trim() === "" ? null : num(waterMin, 32, 90);
  const waterBad = waterMin.trim() !== "" && waterN === null;
  const valid = windN !== null && gustN !== null && lengthN !== null && !waterBad;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await fromTable("team_conditions").upsert({
      team_id: teamId,
      place_name: place?.name ?? null,
      latitude: place?.latitude ?? null,
      longitude: place?.longitude ?? null,
      max_wind_mph: windN, max_gust_mph: gustN, min_water_temp_f: waterN,
      stop_for_lightning: lightning, practice_hours: lengthN,
      updated_by: auth.user?.id, updated_at: new Date().toISOString(),
    }, { onConflict: "team_id" });
    setSaving(false);
    if (error) { toast({ title: "Couldn't save the limits", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["team-conditions", teamId] });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Go or no-go limits</DialogTitle>
          <DialogDescription>The forecast near your boathouse is checked against these for each practice.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="cond-place">Boathouse location</Label>
            {place && (
              <div className="mt-1 flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{place.name}</span>
                <Button variant="ghost" size="sm" className="h-7" onClick={() => setPlace(null)}>Change</Button>
              </div>
            )}
            {!place && (
              <>
                <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
                  <Input id="cond-place" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Town or city" />
                  <Button type="submit" variant="outline" size="icon" aria-label="Search places" disabled={searching}>
                    {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                </form>
                {results && (
                  <ul className="mt-2 space-y-1">
                    {results.length === 0 && <li className="text-sm text-muted-foreground">No places found. Try the nearest town.</li>}
                    {results.map((p) => (
                      <li key={`${p.latitude},${p.longitude}`}>
                        <button type="button" onClick={() => setPlace(p)}
                          className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted">{p.name}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="cond-wind">Max wind (mph)</Label>
              <Input id="cond-wind" inputMode="decimal" value={wind} onChange={(e) => setWind(e.target.value)}
                className={cn("mt-1", windN === null && "border-destructive")} />
            </div>
            <div>
              <Label htmlFor="cond-gust">Max gusts (mph)</Label>
              <Input id="cond-gust" inputMode="decimal" value={gust} onChange={(e) => setGust(e.target.value)}
                className={cn("mt-1", gustN === null && "border-destructive")} />
            </div>
            <div>
              <Label htmlFor="cond-water">Min water (°F)</Label>
              <Input id="cond-water" inputMode="decimal" value={waterMin} onChange={(e) => setWaterMin(e.target.value)}
                placeholder="Off" className={cn("mt-1", waterBad && "border-destructive")} />
            </div>
            <div>
              <Label htmlFor="cond-length">Practice length (hours)</Label>
              <Input id="cond-length" inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)}
                className={cn("mt-1", lengthN === null && "border-destructive")} />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="cond-lightning">No-go when thunderstorms are forecast</Label>
            <Switch id="cond-lightning" checked={lightning} onCheckedChange={setLightning} />
          </div>
          <p className="text-xs text-muted-foreground">
            Within 80% of a limit shows as caution. Leave the water minimum empty to skip it.
          </p>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={!valid || saving}>{saving ? "Saving" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ConditionsPanel;
