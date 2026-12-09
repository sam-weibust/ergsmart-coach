import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { stashAuthNext, consumeAuthNext } from "@/lib/authNext";
import { toast } from "sonner";
import { Loader2, ArrowLeft, Mail, Lock, User, Sparkles, Heart } from "lucide-react";

function pwScore(p: string) {
  let s = 0;
  if (p.length >= 12) s++;
  if (/[A-Z]/.test(p)) s++;
  if (/[a-z]/.test(p)) s++;
  if (/[0-9]/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  return s;
}
import crewsyncLogo from "@/assets/crewsync-logo-full.jpg";

const SIGNUP_ROLES = [
  { value: "athlete", label: "Athlete", desc: "I compete and train" },
  { value: "coxswain", label: "Coxswain", desc: "I cox a boat" },
  { value: "coach", label: "Coach", desc: "I coach a team" },
  { value: "organizer", label: "Organizer", desc: "I manage a program or club" },
] as const;

export type AuthTab = "signin" | "signup";

interface AuthProps {
  /** Which tab opens first. `/auth` → "signin", `/auth/signup` → "signup". */
  defaultTab?: AuthTab;
}

const Auth = ({ defaultTab = "signin" }: AuthProps) => {
  // Controlled rather than `defaultValue`: React keeps this component mounted
  // when routing between /auth and /auth/signup (same element type), so a
  // defaultValue would be read once and the tab would never switch.
  const [activeTab, setActiveTab] = useState<AuthTab>(defaultTab);
  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [signupRole, setSignupRole] = useState("athlete");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const referralCode = searchParams.get("ref");

  // Persist ?next= before any sign-in attempt: the OAuth round-trip returns to
  // window.location.origin and loses the query string, so reading it at
  // navigate() time would be too late.
  const nextParam = searchParams.get("next");
  useEffect(() => { stashAuthNext(nextParam); }, [nextParam]);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwScore(password) < 5) {
      toast.error("Password must be 12+ characters with uppercase, lowercase, number, and special character.");
      return;
    }
    if (!termsAccepted) {
      toast.error("You must accept the Terms of Service and Privacy Policy to create an account.");
      return;
    }
    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            role: signupRole,
            accepted_terms_at: new Date().toISOString(),
            terms_version: "1.0",
          },
        },
      });

      if (error) throw error;

      // Handle referral
      if (referralCode && data.user) {
        try {
          // Find referrer by username (referral code = username)
          const { data: referrer } = await supabase
            .from("profiles")
            .select("id")
            .eq("username", referralCode)
            .maybeSingle();

          if (referrer) {
            await supabase.from("referrals" as any).insert({
              referrer_user_id: referrer.id,
              referred_user_id: data.user.id,
              referrer_code: referralCode,
              rewarded_at: new Date().toISOString(),
            });
            toast.success("🎉 Welcome! You and your referrer both earned a reward!");
          }
        } catch {
          // Referral tracking failure shouldn't block signup
        }
      } else {
        toast.success("Account created! Check your email to confirm, then sign in.");
      }
      // If email confirmation is disabled Supabase returns a session immediately
      // and onAuthStateChange SIGNED_IN in App.tsx will navigate to /dashboard.
      // If confirmation is required, we stay on /auth so the user can sign in
      // after confirming — do NOT navigate() here unconditionally.
      if (data.session) {
        // Session already established (email confirmation disabled) — navigate now.
        navigate("/dashboard", { replace: true });
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to create account");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        // Redirect to origin root — onAuthStateChange SIGNED_IN in App.tsx
        // will navigate to /dashboard once the session is established.
        redirectTo: window.location.origin,
      },
    });
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      toast.success("Signed in successfully!");
      navigate(consumeAuthNext() ?? "/dashboard");
    } catch (error: any) {
      toast.error(error.message || "Failed to sign in");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left side - Branding panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-surface-1 border-r border-border relative overflow-hidden items-center justify-center p-12">
        {/* Background decorations */}
      
        <div className="relative text-center text-foreground max-w-md animate-fade-in">
          <img 
            src={crewsyncLogo} 
            alt="CrewSync" 
            className="h-20 mx-auto mb-8 rounded-2xl shadow-lg border-2 border-border-strong animate-float" 
          />
          <h1 className="text-4xl font-bold mb-4">Welcome to CrewSync</h1>
          <p className="text-muted-foreground text-lg mb-8 leading-relaxed">
            Your AI-powered rowing coach. Train smarter, get stronger, and reach your peak performance.
          </p>
          <div className="flex items-center justify-center gap-6 text-muted-foreground text-sm [&_svg]:text-primary">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              AI Powered
            </div>
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4" />
              Made for Rowers
            </div>
          </div>
        </div>
      </div>

      {/* Right side - Auth forms */}
      <div className="flex-1 flex flex-col bg-background">
        {/* Back button */}
        <div className="p-4">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => navigate("/")}
            className="gap-2 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Button>
        </div>
        
        <div className="flex-1 flex items-center justify-center px-4 pb-12">
          <div className="w-full max-w-md">
            {/* Logo and branding - mobile only */}
            <div className="text-center mb-8 lg:hidden">
              <img 
                src={crewsyncLogo} 
                alt="CrewSync" 
                className="h-16 mx-auto mb-6 rounded-xl shadow-lg border border-border" 
              />
              <h1 className="text-3xl font-bold mb-2">
                Welcome to <span className="text-gradient">CrewSync</span>
              </h1>
              <p className="text-muted-foreground">Your personalized rowing training partner</p>
            </div>

            <Card className="shadow-medium border-2 animate-fade-in-up">
            <CardHeader className="pb-4">
                <CardTitle className="text-2xl">Get Started</CardTitle>
                <CardDescription className="text-base">Sign in or create an account to access your training</CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs
                  value={activeTab}
                  onValueChange={(v) => setActiveTab(v as AuthTab)}
                  className="w-full"
                >
                  <TabsList className="grid w-full grid-cols-2 mb-6 h-12">
                    <TabsTrigger value="signin" className="text-sm font-medium">Sign In</TabsTrigger>
                    <TabsTrigger value="signup" className="text-sm font-medium">Create Account</TabsTrigger>
                  </TabsList>

                  <TabsContent value="signin" className="mt-0">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="w-full flex items-center justify-center gap-3 bg-surface-2 border border-border-strong rounded-lg px-4 py-3 text-sm font-medium text-foreground hover:bg-surface-3 active:bg-surface-3 transition-colors shadow-sm"
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                        <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                        <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
                        <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                        <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
                      </svg>
                      Sign in with Google
                    </button>
                    <div className="relative my-5">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-border" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-surface-2 px-2 text-muted-foreground">or</span>
                      </div>
                    </div>
                    <form onSubmit={handleSignIn} className="space-y-5">
                      <div className="space-y-2">
                        <Label htmlFor="signin-email" className="text-sm font-medium">Email</Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="signin-email"
                            type="email"
                            placeholder="your@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="pl-10"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signin-password" className="text-sm font-medium">Password</Label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="signin-password"
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            className="pl-10"
                          />
                        </div>
                      </div>

                      <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
                        {isLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Signing in...
                          </>
                        ) : (
                          "Sign In"
                        )}
                      </Button>
                    </form>
                  </TabsContent>

                  <TabsContent value="signup" className="mt-0">
                    {/* Role selector */}
                    <div className="grid grid-cols-2 gap-2 mb-5">
                      {SIGNUP_ROLES.map((r) => (
                        <button
                          key={r.value}
                          type="button"
                          onClick={() => setSignupRole(r.value)}
                          className={`p-3 rounded-lg border text-left transition-colors ${
                            signupRole === r.value
                              ? "border-primary bg-primary/10"
                              : "border-border hover:border-border-strong"
                          }`}
                        >
                          <p className={`text-sm font-semibold ${signupRole === r.value ? "text-foreground" : ""}`}>{r.label}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{r.desc}</p>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="w-full flex items-center justify-center gap-3 bg-surface-2 border border-border-strong rounded-lg px-4 py-3 text-sm font-medium text-foreground hover:bg-surface-3 active:bg-surface-3 transition-colors shadow-sm"
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                        <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                        <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
                        <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                        <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
                      </svg>
                      Sign up with Google
                    </button>
                    <div className="relative my-5">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-border" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-surface-2 px-2 text-muted-foreground">or</span>
                      </div>
                    </div>
                    <form onSubmit={handleSignUp} className="space-y-5">
                      <div className="space-y-2">
                        <Label htmlFor="signup-name" className="text-sm font-medium">Full Name</Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="signup-name"
                            type="text"
                            placeholder="John Doe"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                            className="pl-10"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signup-email" className="text-sm font-medium">Email</Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="signup-email"
                            type="email"
                            placeholder="your@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="pl-10"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signup-password" className="text-sm font-medium">Password</Label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="signup-password"
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={12}
                            className="pl-10"
                          />
                        </div>
                        {password.length > 0 && (() => {
                          const score = pwScore(password);
                          const colors = ["bg-destructive", "bg-destructive", "bg-warning", "bg-warning", "bg-primary", "bg-success"];
                          const labels = ["Weak", "Weak", "Fair", "Fair", "Good", "Strong"];
                          return (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full transition-all ${colors[score]}`} style={{ width: `${(score / 5) * 100}%` }} />
                                </div>
                                <span className="text-xs text-muted-foreground">{labels[score]}</span>
                              </div>
                              <p className="text-xs text-muted-foreground">12+ chars, uppercase, lowercase, number, special character</p>
                            </div>
                          );
                        })()}
                        {password.length === 0 && <p className="text-xs text-muted-foreground">Minimum 12 characters</p>}
                      </div>

                      <div className="flex items-start gap-3">
                        <Checkbox
                          id="terms"
                          checked={termsAccepted}
                          onCheckedChange={(v) => setTermsAccepted(v === true)}
                          className="mt-0.5"
                        />
                        <label htmlFor="terms" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
                          I am at least 13 years old and agree to the{" "}
                          <Link to="/terms" className="underline hover:text-foreground" target="_blank">Terms of Service</Link>
                          {" "}and{" "}
                          <Link to="/privacy" className="underline hover:text-foreground" target="_blank">Privacy Policy</Link>.
                        </label>
                      </div>

                      <Button type="submit" className="w-full" size="lg" disabled={isLoading || !termsAccepted}>
                        {isLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Creating account...
                          </>
                        ) : (
                          "Create Account"
                        )}
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          
            <p className="text-center text-xs text-muted-foreground mt-6">
              <Link to="/terms" className="underline hover:text-foreground">Terms of Service</Link>
              {" · "}
              <Link to="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;