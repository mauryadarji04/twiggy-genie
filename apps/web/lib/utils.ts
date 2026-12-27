import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const rs = (paise = 0) => `₹${(paise / 100).toFixed(paise % 100 === 0 ? 0 : 2)}`;
export const rsExact = (paise = 0) => `₹${(paise / 100).toFixed(2)}`;

export const CITIES: Record<string, [number, number]> = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
};

export const ALLERGENS = [
  { id: "peanut", label: "Peanut" },
  { id: "dairy", label: "Dairy" },
  { id: "gluten", label: "Gluten" },
  { id: "egg", label: "Egg" },
  { id: "soy", label: "Soy" },
  { id: "shellfish", label: "Shellfish" },
  { id: "tree_nut", label: "Tree nut" },
] as const;

export const DIETS = [
  { id: "veg", label: "Veg", dot: "#16a34a" },
  { id: "jain", label: "Jain", dot: "#059669" },
  { id: "eggetarian", label: "Eggetarian", dot: "#d97706" },
  { id: "nonveg", label: "Non-veg", dot: "#dc2626" },
] as const;

export const ORDER_STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

export const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searching safe restaurants",
  get_menu: "Fetching filtered menu",
  add_to_cart: "Adding dish to cart",
  update_cart_item: "Updating cart quantity",
  view_cart: "Checking live cart",
  preview_order: "Validating & preparing preview",
  place_order: "Placing confirmed order",
  track_order: "Checking order status",
  cancel_order: "Cancelling order",
};

export function cityQuickPrompts(city?: string, diet?: string): { label: string; prompt: string }[] {
  const hasPaneerBiryani = city === "Mumbai" || city === "Hyderabad" || city === "Chennai";
  if (diet === "jain") {
    return [
      { label: "Jain lunch", prompt: "Find me a Jain lunch under ₹400" },
      { label: "Quick delivery", prompt: "Something Jain delivered in 25 minutes" },
      { label: "Order preview", prompt: "Show me the order preview" },
    ];
  }
  return [
    hasPaneerBiryani
      ? { label: "Paneer Biryani", prompt: "Find Paneer Biryani near me" }
      : { label: "Spicy under ₹300", prompt: "Find spicy food under ₹300 in 30 minutes" },
    { label: "Fastest delivery", prompt: "What can arrive in under 20 minutes?" },
    { label: "Top rated nearby", prompt: "Show top rated open restaurants near me" },
    { label: "Hinglish order", prompt: "Bhai 350 ke andar kuch tasty dikhao" },
  ];
}
