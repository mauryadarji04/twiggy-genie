import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[var(--muted)] text-[var(--fg)]",
        brand: "bg-[var(--leaf)]/12 text-[var(--leaf)] dark:bg-[var(--leaf)]/25 dark:text-[#7ee0bc]",
        accent: "bg-[var(--turmeric)]/22 text-[#6f4b00] dark:text-[#f8cf6e]",
        danger: "bg-[var(--chili-bg)] text-[var(--chili)]",
        outline: "border border-[var(--border)] text-[var(--muted-fg)]",
        success: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
