"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { ShinyText } from "@/components/bits/ambient";

// Safe inline markdown renderer (bold, inline code) with zero dangerouslySetInnerHTML.
function renderInline(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[var(--fg)]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="rounded bg-[var(--muted)] px-1.5 py-0.5 font-[family-name:var(--font-jetbrains)] text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

function renderText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;
    const bullet = trimmed.match(/^[-•*]\s+(.*)$/);
    if (bullet) {
      return (
        <div key={i} className="flex gap-2 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--turmeric)]" />
          <span>{renderInline(bullet[1], `b${i}`)}</span>
        </div>
      );
    }
    return <p key={i} className="leading-relaxed">{renderInline(line, `p${i}`)}</p>;
  });
}

export const ChatMessage = React.memo(function ChatMessage({
  kind,
  text,
  streaming,
  isSystem,
}: {
  kind: "me" | "genie";
  text: string;
  streaming?: boolean;
  isSystem?: boolean;
}) {
  if (kind === "me") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="ml-auto max-w-[82%] sm:max-w-[70%] rounded-2xl rounded-br-sm bg-[var(--leaf)] px-4 py-2.5 text-sm leading-relaxed text-[var(--leaf-fg)] shadow-sm whitespace-pre-wrap break-words"
      >
        {text}
      </motion.div>
    );
  }

  if (isSystem) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto flex max-w-md items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--muted-fg)]"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--turmeric)]" />
        {text}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex max-w-[92%] sm:max-w-[82%] items-start gap-2.5"
    >
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--turmeric)]/20 text-[var(--leaf)] dark:text-[var(--turmeric)]">
        <Sparkles className="h-3.5 w-3.5" />
      </div>
      <div
        className={cn(
          "min-w-0 rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] break-words"
        )}
      >
        {text ? (
          <div className="space-y-1">
            {renderText(text)}
            {streaming && <span className="stream-caret" aria-hidden="true" />}
          </div>
        ) : (
          <ShinyText className="text-xs">Genie is thinking…</ShinyText>
        )}
      </div>
    </motion.div>
  );
});
