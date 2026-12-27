import { allergenHit } from "./allergen-validator";
import { dietAllows, type Diet } from "./diet-validator";
import { restaurantProblems } from "./restaurant-validator";
type Dish = { name: string; vegType: string; jainFriendly: boolean; allergens: string[] };

export const isSafe = (d: Dish, diet: Diet, allergens: string[]) => dietAllows(d, diet) && !allergenHit(d, allergens);
export function orderProblems(o: { restaurant: { isOpen: boolean; city: string }; city: string; dishes: Dish[];
  diet: Diet; allergens: string[]; totalPaise: number; maxTotalPaise?: number | null }) {
  return [...restaurantProblems(o.restaurant, o.city),
    ...o.dishes.filter(d => !isSafe(d, o.diet, o.allergens)).map(d => `${d.name} breaks your diet or allergen rules`),
    ...(o.maxTotalPaise != null && o.totalPaise > o.maxTotalPaise ? ["Total including delivery is over the limit you gave"] : [])];
}
