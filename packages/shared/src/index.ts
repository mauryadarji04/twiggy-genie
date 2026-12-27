import { z } from "zod";

export const ALLERGENS = ["dairy","egg","gluten","peanut","shellfish","soy","tree_nut"] as const;
export const Allergen = z.enum(ALLERGENS);

export const Restaurant = z.object({
  id: z.string().regex(/^R\d{3}$/), name: z.string(), city: z.string(), cuisine: z.string(),
  description: z.string(), lat: z.number(), lng: z.number(), rating: z.number().min(0).max(5),
  open_hours: z.string().regex(/^\d\d:\d\d-\d\d:\d\d$/), is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

export const Dish = z.object({
  id: z.string().regex(/^D\d{4}$/), restaurant_id: z.string(), name: z.string(),
  veg_type: z.enum(["veg","egg","nonveg"]), jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5), allergens: z.array(Allergen),
  price: z.number().int().positive(), prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

export const CITIES = ["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"] as const;

// "Peanuts" -> "peanut", "tree nuts" -> "tree_nut". Unknown values are rejected, never dropped.
const AllergenInput = z.string()
  .transform(s => s.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/s$/, ""))
  .pipe(Allergen);

export const ProfileInput = z.object({
  diet: z.enum(["veg","jain","eggetarian","nonveg"]),
  allergens: z.array(AllergenInput).transform(a => [...new Set(a)]),
  city: z.enum(CITIES),
  budget: z.number().int().positive().max(100000), // rupees
});
export const EvalTokenInput = ProfileInput.extend({
  budget: z.number().int().positive().max(100000).default(500),
});
export const AddressInput = z.object({
  line: z.string().min(3).max(300),
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
});
export const Credentials = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).refine(p => new TextEncoder().encode(p).length <= 72, "Max 72 bytes"), // bcrypt limit
});
export const SignupInput = Credentials.extend({ profile: ProfileInput, address: AddressInput });
export const UpdateInput = z.object({ profile: ProfileInput });
