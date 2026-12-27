"use client";
import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, ChevronDown, Loader2, XCircle, Wrench } from "lucide-react";
import { cn, TOOL_LABELS } from "@/lib/utils";
import { ShinyText } from "@/components/bits/ambient";

export const ToolTrace = React.memo(function ToolTrace({
  name,
  status,
  input,
  result,
}: {
  name: string;
  status: "running" | "ok" | "error";
  input: any;
  result?: any;
}) {
  const [open, setOpen] = React.useState(false);
  const label = TOOL_LABELS[name] ?? name;

  return (
    <div className="ml-9.5 max-w-[85%] sm:max-w-[75%]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "group inline-flex w-full sm:w-auto items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer",
          status === "running" && "border-[var(--turmeric)]/40 bg-[var(--turmeric)]/10 text-[var(--fg)]",
          status === "ok" && "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-fg)] hover:border-[var(--leaf)]/35",
          status === "error" && "border-[var(--chili)]/30 bg-[var(--chili-bg)] text-[var(--chili)]"
        )}
      >
        {status === "running" && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--turmeric)]" />}
        {status === "ok" && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
        {status === "error" && <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--chili)]" />}
        {status === "running" ? (
          <ShinyText className="truncate">{label}…</ShinyText>
        ) : (
          <span className="truncate font-medium">{label}</span>
        )}
        <span className="hidden sm:inline-flex items-center gap-1 rounded bg-[var(--muted)] px-1.5 py-0.5 font-[family-name:var(--font-jetbrains)] text-[10px] text-[var(--muted-fg)]">
          <Wrench className="h-2.5 w-2.5" />
          {name}
        </span>
        <ChevronDown
          className={cn(
            "ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-200",
            open && "rotate-180"
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="nice-scroll mt-1.5 max-h-52 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 font-[family-name:var(--font-jetbrains)] text-[11px] leading-relaxed text-[var(--fg)]">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">Input</div>
              <pre className="m-0 whitespace-pre-wrap break-words">{JSON.stringify(input, null, 2)}</pre>
              {result !== undefined && (
                <>
                  <div className="mb-1.5 mt-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">Result</div>
                  <pre className="m-0 whitespace-pre-wrap break-words">{JSON.stringify(result, null, 2)}</pre>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
