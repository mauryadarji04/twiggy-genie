"use client";
import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Clock, RotateCcw, XCircle } from "lucide-react";
import { cn, ORDER_STEPS, rs } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function statusVariant(status: string): "success" | "accent" | "danger" | "brand" {
  if (status === "DELIVERED") return "success";
  if (status === "CANCELLED") return "danger";
  if (status === "OUT_FOR_DELIVERY") return "accent";
  return "brand";
}

export const OrderCard = React.memo(function OrderCard({
  order,
  busy,
  onReorder,
  onCancel,
}: {
  order: any;
  busy: boolean;
  onReorder: (order: any) => void;
  onCancel: (orderId: string) => void;
}) {
  const [open, setOpen] = React.useState(
    ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"].includes(order.status)
  );
  const [confirmingCancel, setConfirmingCancel] = React.useState(false);

  const stepIdx = ORDER_STEPS.findIndex((s) => s.key === order.status);
  const canCancel = ["PLACED", "ACCEPTED"].includes(order.status);
  const isCancelled = order.status === "CANCELLED";

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-clip">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--muted)]/50 cursor-pointer"
      >
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-[var(--fg)]">
            {order.restaurant?.name ?? "Order"}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <Badge variant={statusVariant(order.status)} className="px-2 py-0 text-[10px]">
              {order.status.replaceAll("_", " ").toLowerCase()}
            </Badge>
            <span className="font-[family-name:var(--font-jetbrains)] text-[10px] text-[var(--muted-fg)]">
              {rs(order.totalPaise)}
            </span>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-[var(--muted-fg)] transition-transform duration-200",
            open && "rotate-180"
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-[var(--border)]"
          >
            <div className="space-y-3 p-3 text-xs">
              <div className="flex items-center justify-between text-[11px] text-[var(--muted-fg)]">
                <span className="font-[family-name:var(--font-jetbrains)]">
                  #{order.id.slice(-6)}
                </span>
                {order.etaAt && !isCancelled && order.status !== "DELIVERED" && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Due {new Date(order.etaAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>

              {/* Progress Stepper */}
              {!isCancelled ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1">
                    {ORDER_STEPS.map((s, idx) => (
                      <div
                        key={s.key}
                        title={s.label}
                        className={cn(
                          "h-1.5 flex-1 rounded-full transition-colors duration-300",
                          idx <= stepIdx ? "bg-[var(--leaf)]" : "bg-[var(--muted)]",
                          idx === stepIdx && order.status !== "DELIVERED" && "bg-[var(--turmeric)]"
                        )}
                      />
                    ))}
                  </div>
                  <div className="flex justify-between text-[10px] text-[var(--muted-fg)]">
                    <span>{ORDER_STEPS[Math.max(0, stepIdx)]?.label}</span>
                    <span>{Math.max(0, stepIdx + 1)}/{ORDER_STEPS.length}</span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg bg-[var(--chili-bg)] px-2.5 py-1.5 text-[11px] text-[var(--chili)]">
                  <XCircle className="h-3.5 w-3.5" />
                  Order cancelled
                </div>
              )}

              {/* Timeline events */}
              <ol className="space-y-1 border-l-2 border-[var(--border)] pl-3 text-[11px] text-[var(--muted-fg)]">
                {(order.events ?? []).map((e: any) => (
                  <li key={e.id} className="relative flex justify-between gap-2">
                    <span className="capitalize">{e.status.replaceAll("_", " ").toLowerCase()}</span>
                    <span className="font-[family-name:var(--font-jetbrains)] text-[10px]">
                      {new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ol>

              {/* Actions */}
              {confirmingCancel ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-[var(--chili)]/30 bg-[var(--chili-bg)] p-2">
                  <span className="flex-1 text-[11px] font-medium text-[var(--chili)]">Cancel order?</span>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-6 px-2 text-[11px]"
                    disabled={busy}
                    onClick={() => { setConfirmingCancel(false); onCancel(order.id); }}
                  >
                    Yes
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setConfirmingCancel(false)}
                  >
                    No
                  </Button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    disabled={busy}
                    onClick={() => onReorder(order)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reorder
                  </Button>
                  {canCancel && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => setConfirmingCancel(true)}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
