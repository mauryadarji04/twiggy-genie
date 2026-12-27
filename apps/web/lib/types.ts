export type ChatItem =
  | { id: string; kind: "me"; text: string }
  | { id: string; kind: "genie"; text: string; streaming?: boolean; isSystem?: boolean }
  | { id: string; kind: "tool"; name: string; input: any; status: "running" | "ok" | "error"; result?: any };

export type ToastItem = {
  id: string;
  title: string;
  tone: "info" | "success" | "error";
};

export type Profile = {
  city: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  budgetPaise: number;
};

export type Address = {
  id: string;
  line: string;
  lat: number;
  lng: number;
  createdAt: string;
};

export type DishSummary = {
  id: string;
  name: string;
  pricePaise: number;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly?: boolean;
  spiceLevel?: number;
  allergens?: string[];
  prepMinutes?: number;
  rating?: number;
  etaMinutes?: number;
  restaurantName?: string;
};
