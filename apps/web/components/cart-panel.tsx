"use client";
import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Clock,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn, rs } from "@/lib/utils";
import { AnimatedRupees } from "@/components/bits/animated-rupees";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function CartPanel({
  cart,
  budgetPaise = 50000,
  busy,
  onQty,
  onClear,
  onPreview,
}: {
  cart: any;
  budgetPaise?: number;
  busy: boolean;
  onQty: (dishId: string, qty: number) => void;
  onClear: () => void;
  onPreview: () => void;
}) {
  const lines: any[] = cart?.lines ?? [];
  const totalPaise = cart?.totalPaise ?? 0;
  const pct = budgetPaise > 0 ? Math.min(100, (totalPaise / budgetPaise) * 100) : 0;
  const overBudget = totalPaise > budgetPaise;
  const highValue = totalPaise > 200000;

  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      {/* Top accent header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--leaf)]/12 text-[var(--leaf)] dark:bg-[var(--leaf)]/25 dark:text-[#7ee0bc]">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-[family-name:var(--font-fraunces)] text-base font-semibold leading-tight">
              {cart?.restaurantName ?? "Your cart"}
            </h2>
            <p className="text-[11px] text-[var(--muted-fg)]">
              {lines.length
                ? `${lines.reduce((s, l) => s + l.quantity, 0)} item${lines.reduce((s, l) => s + l.quantity, 0) === 1 ? "" : "s"}${cart.etaMinutes ? ` · ${cart.etaMinutes} min ETA` : ""}`
                : "Synced live with Genie"}
            </p>
          </div>
        </div>
        {lines.length > 0 && (
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            onClick={onClear}
            aria-label="Clear cart"
            title="Clear cart"
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--muted-fg)]" />
          </Button>
        )}
      </div>

      {/* Scrollable items */}
      <div className="nice-scroll flex-1 p-4 space-y-3">
        {!lines.length ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center px-4">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--muted)] text-[var(--muted-fg)]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-[var(--fg)]">Your cart is empty</p>
            <p className="mt-1 text-xs text-[var(--muted-fg)] max-w-[200px]">
              Ask Genie for a dish or tap Add on any recommendation to get started.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {lines.map((l) => (
              <motion.div
                key={l.dishId}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
                transition={{ duration: 0.2 }}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium leading-snug text-[var(--fg)]">
                    {l.name}
                  </span>
                  <span className="shrink-0 font-[family-name:var(--font-jetbrains)] text-xs font-semibold text-[var(--fg)]">
                    {rs(l.linePaise)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--muted-fg)]">
                    {rs(l.pricePaise)} each
                  </span>
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="h-6 w-6 rounded-md"
                      aria-label={`Remove one ${l.name}`}
                      disabled={busy}
                      onClick={() => onQty(l.dishId, l.quantity - 1)}
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className="min-w-[1.5rem] text-center font-[family-name:var(--font-jetbrains)] text-xs font-semibold">
                      {l.quantity}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="h-6 w-6 rounded-md"
                      aria-label={`Add one more ${l.name}`}
                      disabled={busy || l.quantity >= 20}
                      onClick={() => onQty(l.dishId, l.quantity + 1)}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}

        {/* Guardrail warnings / problems */}
        {lines.length > 0 && (
          <div className="space-y-1.5">
            {(cart.problems ?? []).map((p: string) => (
              <div
                key={p}
                className="flex items-start gap-2 rounded-xl border border-[var(--chili)]/30 bg-[var(--chili-bg)] px-3 py-2 text-xs text-[var(--chili)]"
              >
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{p}</span>
              </div>
            ))}
            {(cart.warnings ?? []).map((w: string) => (
              <div
                key={w}
                className="flex items-start gap-2 rounded-xl border border-[var(--turmeric)]/40 bg-[var(--turmeric)]/12 px-3 py-2 text-xs text-[#6f4b00] dark:text-[#f8cf6e]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Totals footer */}
      {lines.length > 0 && (
        <div className="border-t border-[var(--border)] bg-[var(--surface-elevated)] p-4 space-y-3">
          {/* Budget gauge */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--muted-fg)]">Budget ({rs(budgetPaise)})</span>
              <span className={cn("font-medium", overBudget ? "text-[var(--chili)]" : "text-emerald-700 dark:text-emerald-400")}>
                {overBudget ? `Over by ${rs(totalPaise - budgetPaise)}` : `${rs(budgetPaise - totalPaise)} left`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-clip rounded-full bg-[var(--muted)]">
              <motion.div
                initial={false}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  "h-full rounded-full",
                  overBudget ? "bg-[var(--chili)]" : pct > 80 ? "bg-[var(--turmeric)]" : "bg-[var(--leaf)]"
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[var(--muted-fg)]">
              <span>Subtotal</span>
              <AnimatedRupees paise={cart.subtotalPaise ?? 0} className="font-[family-name:var(--font-jetbrains)]" />
            </div>
            <div className="flex justify-between text-[var(--muted-fg)]">
              <span>Delivery fee</span>
              <AnimatedRupees paise={cart.deliveryFeePaise ?? 0} className="font-[family-name:var(--font-jetbrains)]" />
            </div>
            <div className="flex items-center justify-between border-t border-dashed border-[var(--border)] pt-2 text-sm font-bold text-[var(--fg)]">
              <span>Total</span>
              <AnimatedRupees paise={totalPaise} className="font-[family-name:var(--font-jetbrains)] text-base" />
            </div>
          </div>

          {highValue && (
            <Badge variant="accent" className="w-full justify-center py-1">
              <ShieldAlert className="h-3 w-3" />
              Above ₹2,000 — requires double confirmation
            </Badge>
          )}

          {cart.etaMinutes != null && (
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-fg)]">
              <Clock className="h-3 w-3" />
              Estimated delivery in <strong className="text-[var(--fg)]">{cart.etaMinutes} min</strong>
            </div>
          )}

          <Button
            variant="accent"
            size="lg"
            className="w-full"
            disabled={busy || (cart.problems?.length ?? 0) > 0}
            onClick={onPreview}
          >
            <Sparkles className="h-4 w-4" />
            Preview order
          </Button>
        </div>
      )}
    </div>
  );
}
