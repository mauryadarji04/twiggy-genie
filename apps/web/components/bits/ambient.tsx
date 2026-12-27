"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/** React Bits-style animated shimmer text (respects prefers-reduced-motion). */
export function ShinyText({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn("shiny-text font-medium", className)}>{children}</span>;
}

/** React Bits-style compositor-friendly ambient aurora backdrop. */
export function AuroraBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-clip", className)}
    >
      <div className="aurora-blob-1 absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full blur-3xl" />
      <div className="aurora-blob-2 absolute -bottom-28 -right-20 h-[460px] w-[460px] rounded-full blur-3xl" />
      <div className="aurora-blob-3 absolute left-1/3 top-1/3 h-[340px] w-[340px] rounded-full blur-3xl" />
    </div>
  );
}
