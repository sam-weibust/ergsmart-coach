import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  ChevronRight,
  ChevronLeft,
  Download,
  Loader2,
  LogOut,
} from "@/lib/icons";

import { ProfileEditPanel } from "../ProfileEditPanel";
import { AccountSection } from "../AccountSection";
import { NotificationSettings } from "../NotificationSettings";
import Concept2Section from "../Concept2Section";
import ChangeRoleSection from "../ChangeRoleSection";

import type { AthleteTabProps } from "./types";

type SubView =
  | "root"
  | "notifications"
  | "connected"
  | "account";

/**
 * ATHLETE SETTINGS — profile, role, notifications, Concept2 Logbook (team
 * result sync), account, recruiting privacy, data export/delete, sign out.
 * Sub-views render inline with a back button.
 */
export default function SettingsTab(props: AthleteTabProps) {
  const { userId, profile, onRefresh } = props;
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [view, setView] = useState<SubView>("root");
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [signOutLoading, setSignOutLoading] = useState(false);

  const isCoxswain = props.isCoxswain;

  // ── Avatar + grad year live in athlete_profiles ──────────────────────────
  const { data: athleteProfile } = useQuery({
    queryKey: ["settings-athlete-profile", userId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("athlete_profiles")
        .select("avatar_url, grad_year, is_public, directory_opt_in")
        .eq("user_id", userId)
        .maybeSingle();
      return data;
    },
  });

  // ── Privacy toggles (is_public + directory_opt_in on athlete_profiles).
  //    These control the recruiting profile; the global leaderboard opt-in
  //    was removed with the global leaderboard.
  const { data: privacy } = useQuery({
    queryKey: ["settings-privacy", userId],
    queryFn: async () => {
      const { data: ap } = await (supabase as any)
        .from("athlete_profiles")
        .select("is_public, directory_opt_in")
        .eq("user_id", userId)
        .maybeSingle();
      return {
        is_public: (ap as any)?.is_public ?? false,
        directory_opt_in: (ap as any)?.directory_opt_in ?? false,
      };
    },
  });

  // Optimistic local mirror so toggles respond to taps instantly.
  const [privacyLocal, setPrivacyLocal] = useState<{
    is_public: boolean;
    directory_opt_in: boolean;
  } | null>(null);
  useEffect(() => {
    if (privacy) setPrivacyLocal(privacy);
  }, [privacy]);
  const pv = privacyLocal ?? privacy;

  const setAthleteProfileFlag = useMutation({
    mutationFn: async ({ key, value }: { key: "is_public" | "directory_opt_in"; value: boolean }) => {
      const { error } = await (supabase as any)
        .from("athlete_profiles")
        .upsert({ user_id: userId, [key]: value }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-privacy", userId] });
      queryClient.invalidateQueries({ queryKey: ["settings-athlete-profile", userId] });
    },
  });

  const toggleAthleteFlag = (key: "is_public" | "directory_opt_in", v: boolean) => {
    setPrivacyLocal((s) => ({ ...(s ?? privacy!), [key]: v }));
    setAthleteProfileFlag.mutate({ key, value: v });
  };

  // ── Team shout-outs: a new 2k or 6k best goes on the team board ─────────
  const [shoutLocal, setShoutLocal] = useState<boolean | null>(null);
  const shareShoutouts = shoutLocal ?? ((profile as any)?.share_pr_shoutouts !== false);
  const toggleShoutouts = async (v: boolean) => {
    setShoutLocal(v);
    const { error } = await (supabase as any).from("profiles").update({ share_pr_shoutouts: v }).eq("id", userId);
    if (error) {
      setShoutLocal(!v);
      toast({ title: "That didn't save", description: error.message, variant: "destructive" });
    } else {
      void onRefresh();
    }
  };

  // ── Danger zone: reuse the existing edge functions ───────────────────────
  const exportData = async () => {
    setExportLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");
      const resp = await supabase.functions.invoke("export-user-data");
      if (resp.error) throw new Error(resp.error.message);
      const blob = new Blob([JSON.stringify(resp.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "crewsync-data-export.json";
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Export ready", description: "Your data has been downloaded." });
    } catch (e: any) {
      toast({ title: "Export failed", description: e.message, variant: "destructive" });
    } finally {
      setExportLoading(false);
    }
  };

  const deleteAccount = async () => {
    if (deleteConfirmText !== "DELETE") {
      toast({ title: "Type DELETE to confirm", variant: "destructive" });
      return;
    }
    setDeleteLoading(true);
    try {
      const resp = await supabase.functions.invoke("delete-account");
      if (resp.error) throw new Error(resp.error.message);
      if (resp.data?.error) throw new Error(resp.data.error);
      await supabase.auth.signOut();
      navigate("/auth");
      toast({ title: "Account deleted", description: "All your data has been permanently removed." });
    } catch (e: any) {
      toast({ title: "Deletion failed", description: e.message, variant: "destructive" });
      setDeleteLoading(false);
    }
  };

  const signOut = async () => {
    setSignOutLoading(true);
    try {
      await supabase.auth.signOut();
      navigate("/auth");
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
      setSignOutLoading(false);
    }
  };

  const displayName = (profile as any)?.full_name || (profile as any)?.username || "Athlete";
  const email = (profile as any)?.email || "";
  const gradYear = (athleteProfile as any)?.grad_year;
  const avatarUrl = (athleteProfile as any)?.avatar_url;
  const initials = displayName.charAt(0).toUpperCase();

  // ── Sub-view shell with back button ──────────────────────────────────────
  const SubViewShell = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div className="space-y-4">
      <button
        onClick={() => setView("root")}
        className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <ChevronLeft className="h-4 w-4" />
        Settings
      </button>
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </div>
  );

  if (view !== "root") {
    return (
      <div className="pb-6 max-w-2xl mx-auto">
        {view === "notifications" && (
          <SubViewShell title="Notifications">
            <NotificationSettings />
          </SubViewShell>
        )}
        {view === "connected" && (
          <SubViewShell title="Concept2 Logbook">
            <p className="text-sm text-muted-foreground">
              Connect your Concept2 Logbook so your erg pieces sync into your team's results and leaderboard.
            </p>
            <Concept2Section />
          </SubViewShell>
        )}
        {view === "account" && (
          <SubViewShell title="Account">
            <AccountSection />
          </SubViewShell>
        )}
      </div>
    );
  }

  // ── Root settings screen ─────────────────────────────────────────────────
  // Grouped rows with thin dividers (same pattern as the coach Team list).
  const NavRow = ({
    label,
    description,
    onClick,
  }: {
    label: string;
    description?: string;
    onClick: () => void;
  }) => (
    <button
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-3 border-b border-border px-4 py-2 text-left last:border-b-0 transition-colors hover:bg-surface-3"
    >
      <div className="min-w-0 flex-1">
        <p className="text-base text-foreground">{label}</p>
        {description && <p className="truncate text-sm text-muted-foreground">{description}</p>}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
    </button>
  );

  const ToggleRow = ({
    label, description, checked, onChange,
  }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) => (
    <div className="flex min-h-12 items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-b-0">
      <div className="min-w-0 space-y-0.5">
        <Label className="text-base font-normal text-foreground">{label}</Label>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-6">
      {/* ── Profile ───────────────────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="label-caption px-1">Profile</h2>
        <div className="overflow-hidden rounded-lg bg-surface-2">
          <button
            onClick={() => setProfileSheetOpen(true)}
            className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-surface-3"
          >
            <Avatar className="h-12 w-12">
              <AvatarImage src={avatarUrl} />
              <AvatarFallback className="bg-primary text-lg text-primary-foreground">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-foreground">{displayName}</p>
              {email && <p className="truncate text-sm text-muted-foreground">{email}</p>}
              <p className="text-sm text-muted-foreground">
                {(profile as any)?.experience_level ? `${(profile as any).experience_level} · ` : ""}
                {gradYear ? `Class of ${gradYear}` : isCoxswain ? "Coxswain" : "Athlete"}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-subtle" strokeWidth={1.5} />
          </button>
        </div>
      </section>
      <ProfileEditPanel
        open={profileSheetOpen}
        onClose={() => {
          setProfileSheetOpen(false);
          void onRefresh();
          queryClient.invalidateQueries({ queryKey: ["settings-athlete-profile", userId] });
        }}
      />

      {/* ── Role ──────────────────────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="label-caption px-1">Role</h2>
        <div className="rounded-lg bg-surface-2 p-4">
          <p className="mb-3 text-sm text-muted-foreground">Switch between athlete, coxswain, and coach.</p>
          <ChangeRoleSection profile={profile} />
        </div>
      </section>

      {/* ── App ───────────────────────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="label-caption px-1">App</h2>
        <div className="overflow-hidden rounded-lg bg-surface-2">
          <NavRow label="Notifications" description="Practice, lineup and message alerts" onClick={() => setView("notifications")} />
          <NavRow label="Concept2 Logbook" description="Sync erg results to your team" onClick={() => setView("connected")} />
          <NavRow label="Account and security" description="Email, password, devices" onClick={() => setView("account")} />
        </div>
      </section>

      {/* ── Team ──────────────────────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="label-caption px-1">Team</h2>
        <div className="overflow-hidden rounded-lg bg-surface-2">
          <ToggleRow
            label="Shout-outs for new bests"
            description="When you log a faster 2k or 6k, post the time on your team's message board."
            checked={shareShoutouts}
            onChange={toggleShoutouts}
          />
        </div>
      </section>

      {/* ── Recruiting privacy ────────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="label-caption px-1">Recruiting privacy</h2>
        <div className="overflow-hidden rounded-lg bg-surface-2">
          <ToggleRow
            label="Public profile"
            description="Let college coaches view your athlete profile."
            checked={!!pv?.is_public}
            onChange={(v) => toggleAthleteFlag("is_public", v)}
          />
          <ToggleRow
            label="Athlete directory"
            description="Appear in the searchable recruiting directory."
            checked={!!pv?.directory_opt_in}
            onChange={(v) => toggleAthleteFlag("directory_opt_in", v)}
          />
        </div>
      </section>

      {/* ── Your data ─────────────────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="label-caption px-1">Your data</h2>
        <div className="space-y-3 rounded-lg bg-surface-2 p-4">
          <p className="text-sm text-muted-foreground">
            Export or permanently delete your data. Account deletion is a hard delete with no recovery.
          </p>
          <Button onClick={exportData} disabled={exportLoading} variant="outline" className="w-full min-h-[44px]">
            {exportLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
            {exportLoading ? "Preparing export…" : "Export My Data"}
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="w-full min-h-[44px]">Delete My Account</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Permanently delete your account?</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-3 text-sm text-muted-foreground">
                    <p>This immediately and permanently deletes your profile, workouts, scores, logs, plans, and uploaded files.</p>
                    <p className="font-medium text-foreground">This cannot be undone.</p>
                    <p className="text-xs">Type <strong>DELETE</strong> to confirm.</p>
                    <Input
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="Type DELETE"
                      className="font-mono"
                    />
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setDeleteConfirmText("")}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={deleteAccount}
                  disabled={deleteLoading || deleteConfirmText !== "DELETE"}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleteLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Permanently Delete Everything"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </section>

      {/* Sign out */}
      <Button onClick={signOut} disabled={signOutLoading} variant="outline" className="w-full min-h-[44px]">
        {signOutLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <LogOut className="h-4 w-4 mr-2" />}
        Sign Out
      </Button>
    </div>
  );
}
