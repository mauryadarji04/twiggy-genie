"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * React Bits-style cursor-tracking spotlight card.
 * Updates CSS custom properties directly on the DOM node so mouse moves cause zero React re-renders.
 */
export function SpotlightCard({
  className,
  children,
  onMouseMove,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    onMouseMove?.(e);
  };

  return (
    <div
      onMouseMove={handleMove}
      className={cn(
        "spotlight-card rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition-shadow duration-200 hover:shadow-[0_8px_30px_-12px_rgba(20,52,43,0.18)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
