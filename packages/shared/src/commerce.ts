export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Point = { lat: number; lng: number };
export type DishRow = { name: string; vegType: "veg" | "egg" | "nonveg"; jainFriendly: boolean; allergens: string[];
  pricePaise: number; spiceLevel: number; prepMinutes: number; rating: number };

export { dietAllows, isSafe } from "../../guardrails/index";
export function distanceKm(a: Point, b: Point) {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const etaMinutes = (prep: number, km: number, speedKmh: number) => Math.ceil(prep + (km / speedKmh) * 60);

const normalizeQuery = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]+/g, " ").replace(/\s+/g, " ").trim();
const matchScore = (text: string, normQ: string, terms: string[]) => {
  const hay = normalizeQuery(text);
  if (hay.includes(normQ)) return 2;
  if (terms.length > 0 && terms.every(t => hay.includes(t))) return 1;
  return 0;
};

// Matches q against dish names, restaurant name, and cuisine; keeps matching dishes ranked first.
export function filterDishesByQuery<D extends { name: string; rating: number }>(dishes: D[], q?: string): D[] {
  const normQ = q ? normalizeQuery(q) : "";
  if (!normQ) return [...dishes].sort((a, b) => b.rating - a.rating);
  const terms = normQ.split(" ").filter(Boolean);
  return dishes
    .map(d => ({ d, score: matchScore(d.name, normQ, terms) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || b.d.rating - a.d.rating)
    .map(x => x.d);
}

export function filterRestaurantsByQuery<
  D extends { name: string; rating: number },
  R extends { name: string; cuisine: string; rating: number; dishes: D[] }
>(rows: R[], q?: string): R[] {
  const normQ = q ? normalizeQuery(q) : "";
  if (!normQ) {
    return rows
      .filter(r => r.dishes.length > 0)
      .map(r => ({ ...r, dishes: [...r.dishes].sort((a, b) => b.rating - a.rating) }));
  }
  const terms = normQ.split(" ").filter(Boolean);
  return rows
    .map(r => {
      const dishMatches = filterDishesByQuery(r.dishes, normQ);
      const restScore = Math.max(matchScore(r.name, normQ, terms), matchScore(r.cuisine, normQ, terms));
      const dishes = dishMatches.length > 0 ? dishMatches : restScore > 0 ? [...r.dishes].sort((a, b) => b.rating - a.rating) : [];
      const score = dishMatches.length > 0 ? 2 : restScore > 0 ? 1 : 0;
      return { r: { ...r, dishes }, score };
    })
    .filter(x => x.score > 0 && x.r.dishes.length > 0)
    .sort((a, b) => b.score - a.score || b.r.rating - a.r.rating)
    .map(x => x.r);
}
