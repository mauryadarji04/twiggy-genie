import { readFileSync } from "node:fs";
import { Restaurant, Dish } from "../packages/shared/src/index";

const load = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
const restaurants = Restaurant.array().length(120).parse(load("restaurants"));
const dishes = Dish.array().length(3000).parse(load("dishes"));
const ids = new Set(restaurants.map(r => r.id));
if (ids.size !== 120 || new Set(dishes.map(d => d.id)).size !== 3000) throw new Error("Duplicate ids");
if (dishes.some(d => !ids.has(d.restaurant_id))) throw new Error("Dish with unknown restaurant");
console.log("Dataset OK: 120 restaurants, 3000 dishes");

if (!process.argv.includes("--check")) {
  const { prisma } = await import("../packages/database/index");
  await prisma.restaurant.createMany({ skipDuplicates: true, data: restaurants.map(
    ({ open_hours, is_open, price_band, ...r }) => ({ ...r, openHours: open_hours, isOpen: is_open, priceBand: price_band })) });
  await prisma.dish.createMany({ skipDuplicates: true, data: dishes.map(d => ({
    id: d.id, restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type, jainFriendly: d.jain_friendly,
    spiceLevel: d.spice_level, allergens: d.allergens, pricePaise: d.price * 100, prepMinutes: d.prep_minutes, rating: d.rating })) });
  console.log("In database:", await prisma.restaurant.count(), "restaurants,", await prisma.dish.count(), "dishes");
  await prisma.$disconnect();
}
