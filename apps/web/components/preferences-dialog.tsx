"use client";
import * as React from "react";
import { MapPin, ShieldCheck, Wallet } from "lucide-react";
import { ALLERGENS, CITIES, DIETS, cn } from "@/lib/utils";
import type { Profile } from "@/lib/types";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";

export function PreferencesDialog({
  open,
  onClose,
  profile,
  currentAddress,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  currentAddress?: string;
  onSave: (next: { city: string; diet: string; allergens: string[]; budget: number; addressLine?: string }) => Promise<void>;
}) {
  const [city, setCity] = React.useState(profile.city);
  const [diet, setDiet] = React.useState(profile.diet);
  const [allergens, setAllergens] = React.useState<string[]>(profile.allergens);
  const [budget, setBudget] = React.useState(String(Math.round(profile.budgetPaise / 100)));
  const [addressLine, setAddressLine] = React.useState(currentAddress ?? "");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setCity(profile.city);
      setDiet(profile.diet);
      setAllergens(profile.allergens);
      setBudget(String(Math.round(profile.budgetPaise / 100)));
      setAddressLine(currentAddress ?? "");
    }
  }, [open, profile, currentAddress]);

  const toggleAllergen = (id: string) =>
    setAllergens((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));

  const cityChanged = city !== profile.city;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        city,
        diet,
        allergens,
        budget: Number(budget) || 500,
        addressLine: cityChanged ? addressLine.trim() : undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Safety & Preferences"
      description="Enforced automatically on every search, cart edit, and MCP tool call."
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)]" htmlFor="pref-city">
            <MapPin className="h-3.5 w-3.5 text-[var(--turmeric)]" />
            Delivery city
          </label>
          <Select id="pref-city" value={city} onChange={(e) => setCity(e.target.value)}>
            {Object.keys(CITIES).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          {cityChanged && (
            <Input
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder={`New delivery address in ${city}`}
              minLength={3}
              required
              aria-label="New delivery address"
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--fg)]">Dietary preference</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DIETS.map((d) => {
              const active = diet === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDiet(d.id as Profile["diet"])}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer",
                    active
                      ? "border-[var(--leaf)] bg-[var(--leaf)] text-[var(--leaf-fg)] shadow-sm"
                      : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg)] hover:bg-[var(--muted)]"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: active ? "#f8cf6e" : d.dot }}
                  />
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Allergens to strictly block
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((a) => {
              const active = allergens.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => toggleAllergen(a.id)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer",
                    active
                      ? "border-[var(--chili)] bg-[var(--chili-bg)] text-[var(--chili)]"
                      : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-fg)] hover:text-[var(--fg)]"
                  )}
                >
                  {active ? `✕ ${a.label}` : a.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)]" htmlFor="pref-budget">
            <Wallet className="h-3.5 w-3.5 text-[var(--turmeric)]" />
            Default budget (₹)
          </label>
          <Input
            id="pref-budget"
            type="number"
            min={1}
            max={100000}
            required
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
          <p className="text-[11px] text-[var(--muted-fg)]">
            Orders above ₹2,000 always ask for a second explicit confirmation.
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="brand" disabled={saving}>
            {saving ? "Saving…" : "Save preferences"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
