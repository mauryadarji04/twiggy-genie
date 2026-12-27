"use client";
import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Mic, ShieldCheck, Sparkles, UtensilsCrossed, Zap } from "lucide-react";
import { ALLERGENS, CITIES, DIETS, cn } from "@/lib/utils";
import { api } from "@/app/api";
import { AuroraBackground, ShinyText } from "@/components/bits/ambient";
import { BlurText } from "@/components/bits/blur-text";
import { SpotlightCard } from "@/components/bits/spotlight-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";

const FEATURES = [
  { icon: ShieldCheck, title: "Hard safety guardrails", desc: "Diet, allergens & ₹2k checks enforced on the server." },
  { icon: Zap, title: "Real MCP tool calls", desc: "Same 9 typed tools used by Claude, Cursor & Genie." },
  { icon: Mic, title: "Hinglish voice ordering", desc: "Speak naturally with Gnani Prisma STT & Timbre TTS." },
];

export default function AuthScreen({ onAuth }: { onAuth: (token: string) => void }) {
  const [signup, setSignup] = React.useState(false);
  const [showPw, setShowPw] = React.useState(false);
  const [diet, setDiet] = React.useState("veg");
  const [allergens, setAllergens] = React.useState<string[]>([]);
  const [city, setCity] = React.useState("Bengaluru");
  const [budget, setBudget] = React.useState("500");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const toggleAllergen = (id: string) =>
    setAllergens((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const f = new FormData(e.currentTarget);
    const base = { email: String(f.get("email") ?? ""), password: String(f.get("password") ?? "") };
    try {
      const [lat, lng] = CITIES[city] ?? [0, 0];
      const body = signup
        ? {
            ...base,
            profile: { diet, city, budget: Number(budget) || 500, allergens },
            address: { line: String(f.get("line") ?? ""), lat, lng },
          }
        : base;
      const res = await api(signup ? "/auth/signup" : "/auth/login", "", "POST", body);
      onAuth(res.token);
    } catch (x: any) {
      setError(x.message ?? "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-[var(--bg)]">
      <AuroraBackground />

      {/* Minimal top bar */}
      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--leaf)] text-[var(--turmeric)] shadow-sm">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </div>
          <span className="font-[family-name:var(--font-fraunces)] text-lg font-semibold tracking-tight">
            Twiggy Genie
          </span>
        </div>
        <ThemeToggle />
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 pb-12 pt-4 sm:px-8 lg:grid-cols-2">
        {/* Left editorial pitch */}
        <section className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1 text-xs backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-[var(--turmeric)]" />
            <ShinyText>AI + MCP Food Ordering</ShinyText>
          </div>

          <h1 className="font-[family-name:var(--font-fraunces)] text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            <BlurText text="Tell Genie what you’re craving." />
          </h1>

          <p className="max-w-md text-sm sm:text-base leading-relaxed text-[var(--muted-fg)]">
            Search 120 restaurants and 3,000 dishes across 6 Indian cities with strict dietary guardrails, live cart sync, Hinglish voice, and explicit confirmation before every order.
          </p>

          <div className="grid gap-3 pt-2">
            {FEATURES.map(({ icon: Icon, title, desc }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.08, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-start gap-3"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--leaf)] dark:text-[var(--turmeric)] shadow-xs">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--fg)]">{title}</div>
                  <div className="text-xs text-[var(--muted-fg)]">{desc}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Right Spotlight Auth card */}
        <SpotlightCard className="p-6 sm:p-7 shadow-xl backdrop-blur-md">
          {/* Segmented Login / Sign up switcher */}
          <div className="relative mb-5 grid grid-cols-2 rounded-xl bg-[var(--muted)] p-1">
            {[
              { label: "Log in", active: !signup, val: false },
              { label: "Create account", active: signup, val: true },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => { setSignup(tab.val); setError(""); }}
                className={cn(
                  "relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer",
                  tab.active ? "text-[var(--fg)]" : "text-[var(--muted-fg)] hover:text-[var(--fg)]"
                )}
              >
                {tab.active && (
                  <motion.span
                    layoutId="auth-tab-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg bg-[var(--surface)] shadow-xs"
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-fg)]" htmlFor="auth-email">
                Email
              </label>
              <Input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--muted-fg)]" htmlFor="auth-password">
                Password
              </label>
              <div className="relative">
                <Input
                  id="auth-password"
                  name="password"
                  type={showPw ? "text" : "password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  placeholder="8+ characters"
                  minLength={8}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-fg)] hover:text-[var(--fg)] cursor-pointer"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {signup && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden space-y-3.5 pt-1"
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[var(--muted-fg)]" htmlFor="auth-city">City</label>
                      <Select id="auth-city" value={city} onChange={(e) => setCity(e.target.value)}>
                        {Object.keys(CITIES).map((c) => <option key={c} value={c}>{c}</option>)}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[var(--muted-fg)]" htmlFor="auth-budget">Budget (₹)</label>
                      <Input id="auth-budget" type="number" min={1} max={100000} required value={budget} onChange={(e) => setBudget(e.target.value)} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--muted-fg)]" htmlFor="auth-line">Delivery address</label>
                    <Input id="auth-line" name="line" placeholder="Flat, street, landmark" minLength={3} required />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--muted-fg)]">Diet</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {DIETS.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDiet(d.id)}
                          className={cn(
                            "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer",
                            diet === d.id
                              ? "border-[var(--leaf)] bg-[var(--leaf)] text-[var(--leaf-fg)]"
                              : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg)]"
                          )}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--muted-fg)]">Allergens (optional)</span>
                    <div className="flex flex-wrap gap-1.5">
                      {ALLERGENS.map((a) => {
                        const active = allergens.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => toggleAllergen(a.id)}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                              active
                                ? "border-[var(--chili)] bg-[var(--chili-bg)] text-[var(--chili)]"
                                : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-fg)]"
                            )}
                          >
                            {active ? `✕ ${a.label}` : a.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <p role="alert" className="rounded-xl border border-[var(--chili)]/30 bg-[var(--chili-bg)] px-3 py-2 text-xs text-[var(--chili)]">
                {error}
              </p>
            )}

            <Button type="submit" variant="accent" size="lg" className="w-full" disabled={loading}>
              {loading ? "Please wait…" : signup ? "Create account & start ordering" : "Sign in to Twiggy Genie"}
            </Button>
          </form>
        </SpotlightCard>
      </main>
    </div>
  );
}
