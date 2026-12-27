"use client";
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default: "bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)] hover:bg-[var(--muted)]",
        brand: "bg-[var(--leaf)] text-[var(--leaf-fg)] hover:brightness-110 shadow-sm",
        accent: "bg-[var(--turmeric)] text-[var(--turmeric-fg)] font-semibold hover:brightness-105 shadow-sm",
        outline: "border border-[var(--border)] bg-transparent text-[var(--fg)] hover:bg-[var(--muted)]",
        ghost: "bg-transparent text-[var(--fg)] hover:bg-[var(--muted)]",
        destructive: "bg-[var(--chili-bg)] text-[var(--chili)] border border-[var(--chili)]/25 hover:bg-[var(--chili)]/18",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-lg",
        default: "h-9.5 px-4 py-2",
        lg: "h-11 px-5 text-sm font-semibold",
        icon: "h-9 w-9 p-0 rounded-xl",
        "icon-sm": "h-7 w-7 p-0 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";
