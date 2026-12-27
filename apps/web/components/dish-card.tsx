"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { Clock, Flame, Plus, Star, Check, AlertTriangle } from "lucide-react";
import { rs } from "@/lib/utils";
import type { DishSummary } from "@/lib/types";
import { SpotlightCard } from "@/components/bits/spotlight-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function VegIndicator({ type }: { type?: string }) {
  const color =
    type === "nonveg" ? "#dc2626" : type === "egg" ? "#d97706" : "#16a34a";
  return (
    <span
      title={type === "nonveg" ? "Non-veg" : type === "egg" ? "Contains egg" : "Vegetarian"}
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px]"
      style={{ borderColor: color }}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
    </span>
  );
}

export const DishCard = React.memo(function DishCard({
  dish,
  disabled,
  onAdd,
}: {
  dish: DishSummary;
  disabled?: boolean;
  onAdd: (dishId: string) => Promise<void> | void;
}) {
  const [added, setAdded] = React.useState(false);

  const handleAdd = async () => {
    await onAdd(dish.id);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    >
      <SpotlightCard className="p-3.5 h-full flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <VegIndicator type={dish.vegType} />
              <h3 className="truncate text-sm font-semibold text-[var(--fg)]" title={dish.name}>
                {dish.name}
              </h3>
            </div>
            {dish.rating != null && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Star className="h-3 w-3 fill-current" />
                {dish.rating.toFixed(1)}
              </span>
            )}
          </div>

          {dish.restaurantName && (
            <p className="truncate text-xs text-[var(--muted-fg)]">{dish.restaurantName}</p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {dish.jainFriendly && <Badge variant="success">Jain</Badge>}
            {dish.etaMinutes != null && (
              <Badge variant="outline">
                <Clock className="h-3 w-3" />
                {dish.etaMinutes} min
              </Badge>
            )}
            {dish.spiceLevel != null && dish.spiceLevel >= 3 && (
              <Badge variant="danger" title={`Spice level ${dish.spiceLevel}/5`}>
                <Flame className="h-3 w-3" />
                {dish.spiceLevel}/5
              </Badge>
            )}
            {dish.allergens && dish.allergens.length > 0 && (
              <Badge variant="accent" title={`Declared allergens: ${dish.allergens.join(", ")}`}>
                <AlertTriangle className="h-3 w-3" />
                {dish.allergens.join(", ")}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
          <span className="font-[family-name:var(--font-jetbrains)] text-sm font-semibold text-[var(--fg)]">
            {rs(dish.pricePaise)}
          </span>
          <Button
            size="sm"
            variant={added ? "brand" : "accent"}
            disabled={disabled}
            onClick={handleAdd}
          >
            {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {added ? "Added" : "Add"}
          </Button>
        </div>
      </SpotlightCard>
    </motion.div>
  );
});
