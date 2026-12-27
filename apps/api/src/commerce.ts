import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "@twiggy/database";
import { dietAllows, distanceKm, etaMinutes, isSafe, type Diet } from "../../../packages/shared/src/commerce";
import { Allergen } from "../../../packages/shared/src/index";
import { canonicalAllergen } from "../../../packages/guardrails/index";
import { requireAuth } from "./auth";

export const speed = Number(process.env.TRAVEL_SPEED_KMH) || 20;
export const commerce = Router();

const parseAllergens = (raw?: string) => (raw?.split(",") ?? [])
  .map(a => a.trim())
  .filter(Boolean)
  .map(a => Allergen.parse(canonicalAllergen(a) ?? a.toLowerCase()));

export async function context(userId: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const { profile, addresses } = await db.user.findUniqueOrThrow({ where: { id: userId },
    include: { profile: true, addresses: { orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!profile || !addresses[0]) throw Object.assign(new Error("Profile incomplete"), { status: 409 });
  return { city: profile.city, diet: profile.diet as Diet, allergens: profile.allergens, at: addresses[0], budgetPaise: profile.budgetPaise };
}
type Ctx = Awaited<ReturnType<typeof context>>;
// description is untrusted free text, so it is never returned.
const view = <T extends { description: string; lat: number; lng: number }>({ description, ...r }: T, c: Ctx) =>
  ({ ...r, distanceKm: Math.round(distanceKm(c.at, r) * 10) / 10 });
const dishView = (d: any, km: number) => ({ ...d, price: d.pricePaise / 100, etaMinutes: etaMinutes(d.prepMinutes, km, speed) });

const num = z.coerce.number();
const RestaurantQuery = z.object({ city: z.string().optional(), q: z.string().optional(), cuisine: z.string().optional(), minRating: num.optional(),
  maxPriceBand: num.optional(), maxDistanceKm: num.optional(), openOnly: z.enum(["true","false"]).default("true") });
const DishQuery = z.object({ city: z.string().optional(), q: z.string().optional(), cuisine: z.string().optional(), restaurantId: z.string().optional(),
  diet: z.enum(["veg","jain","eggetarian","nonveg"]).optional(), maxPrice: num.optional(), minRating: num.optional(),
  minSpice: num.optional(), maxSpice: num.optional(), maxEta: num.optional(), allergens: z.string().optional(), limit: num.int().min(1).max(50).default(20) });
const like = (s?: string) => (s ? { contains: s, mode: "insensitive" as const } : undefined);

commerce.get("/restaurants", requireAuth, async (req, res) => {
  const f = RestaurantQuery.parse(req.query);
  const c = await context(res.locals.userId);
  const rows = await prisma.restaurant.findMany({ orderBy: [{ rating: "desc" }, { id: "asc" }], where: {
    city: like(f.city ?? c.city), name: like(f.q), cuisine: like(f.cuisine), rating: { gte: f.minRating },
    priceBand: { lte: f.maxPriceBand }, isOpen: f.openOnly === "true" ? true : undefined } });
  res.json(rows.map(r => view(r, c)).filter(r => r.distanceKm <= (f.maxDistanceKm ?? Infinity)));
});

commerce.get("/restaurants/:id{/:menu}", requireAuth, async (req, res) => {
  const c = await context(res.locals.userId);
  const r = await prisma.restaurant.findFirst({ where: { id: String(req.params.id), city: c.city }, include: { dishes: true } });
  if (!r || (req.params.menu && req.params.menu !== "menu")) { res.status(404).json({ error: "Not found" }); return; }
  const { dishes, ...rest } = r;
  const restaurant = view(rest, c);
  if (!req.params.menu) { res.json(restaurant); return; }
  const f = DishQuery.parse(req.query);
  const extra = parseAllergens(f.allergens);
  const safe = dishes.filter(d => isSafe(d, c.diet, [...c.allergens, ...extra]));
  const filtered = safe.filter(d =>
    (!f.q || d.name.toLowerCase().includes(f.q.toLowerCase())) &&
    (!f.diet || dietAllows(d, f.diet)) &&
    (f.maxPrice === undefined || d.pricePaise <= Math.floor(f.maxPrice * 100)) &&
    (f.minRating === undefined || d.rating >= f.minRating) &&
    (f.minSpice === undefined || d.spiceLevel >= f.minSpice) &&
    (f.maxSpice === undefined || d.spiceLevel <= f.maxSpice));
  const out = filtered.map(d => dishView(d, restaurant.distanceKm))
    .filter(d => d.etaMinutes <= (f.maxEta ?? Infinity));
  res.json({ restaurant, dishes: out, hiddenForSafety: dishes.length - safe.length });
});

// Profile diet and allergens always apply; a query can only narrow them.
commerce.get("/dishes", requireAuth, async (req, res) => {
  const f = DishQuery.parse(req.query);
  const c = await context(res.locals.userId);
  const rows = await prisma.dish.findMany({ include: { restaurant: true }, orderBy: [{ rating: "desc" }, { id: "asc" }],
    where: { name: like(f.q), restaurantId: f.restaurantId,
      restaurant: { city: like(f.city ?? c.city), isOpen: true, cuisine: like(f.cuisine) },
      pricePaise: f.maxPrice === undefined ? undefined : { lte: Math.floor(f.maxPrice * 100) },
      rating: { gte: f.minRating }, spiceLevel: { gte: f.minSpice, lte: f.maxSpice } } });
  const extra = parseAllergens(f.allergens);
  const out = rows.filter(d => isSafe(d, c.diet, [...c.allergens, ...extra]) && (!f.diet || dietAllows(d, f.diet)))
    .map(({ restaurant, ...d }) => ({ ...dishView(d, distanceKm(c.at, restaurant)), restaurantName: restaurant.name }))
    .filter(d => d.etaMinutes <= (f.maxEta ?? Infinity));
  res.json(out.slice(0, f.limit));
});

commerce.get("/dishes/:id", requireAuth, async (req, res) => {
  const c = await context(res.locals.userId);
  const row = await prisma.dish.findFirst({ where: { id: String(req.params.id), restaurant: { city: c.city } }, include: { restaurant: true } });
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  const { restaurant, ...d } = row;
  res.json({ ...dishView(d, distanceKm(c.at, restaurant)), safeForYou: isSafe(d, c.diet, c.allergens), restaurantOpen: restaurant.isOpen });
});
