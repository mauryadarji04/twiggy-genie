"use client";
import * as React from "react";
import { useEffect } from "react";
import { animate, useMotionValue, useTransform, motion } from "framer-motion";

/** Smooth spring-interpolated INR currency display for live cart totals. */
export function AnimatedRupees({
  paise = 0,
  className,
}: {
  paise: number;
  className?: string;
}) {
  const mv = useMotionValue(paise);
  const display = useTransform(mv, (latest) => {
    const val = Math.max(0, latest) / 100;
    return `₹${val.toFixed(val % 1 === 0 ? 0 : 2)}`;
  });

  useEffect(() => {
    const ctrl = animate(mv, paise, { duration: 0.35, ease: [0.22, 1, 0.36, 1] });
    return () => ctrl.stop();
  }, [paise, mv]);

  return <motion.span className={className}>{display}</motion.span>;
}
