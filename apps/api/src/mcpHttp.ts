import { Router } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { prisma } from "@twiggy/database";
import { dietAllows, distanceKm, etaMinutes, filterDishesByQuery, filterRestaurantsByQuery, isSafe } from "../../../packages/shared/src/commerce";
import { canonicalAllergen } from "../../../packages/guardrails/index";
import { requireAuth } from "./auth";
import { context, speed } from "./commerce";
import { buildServer, type Service } from "./mcp";
import * as o from "./orders";

const extraAllergens = (list: string[] = []) => list.map(x => {
  const c = canonicalAllergen(x);
  if (!c) throw Object.assign(new Error(`Unknown allergen: ${x}`), { expose: true });
  return c;
});

// Safe open-restaurant dishes with ETA, after the optional narrowing filters.
async function pick(userId: string, a: any, where: object) {
  const c = await context(userId);
  const allergens = [...c.allergens, ...extraAllergens(a.exclude_allergens)];
  const rows = await prisma.restaurant.findMany({ where, include: { dishes: true }, orderBy: [{ rating: "desc" }, { id: "asc" }] });
  return rows.map(({ description: _desc, ...r }) => {
    const km = distanceKm(c.at, r);
    const safe = r.dishes.filter(d => isSafe(d, c.diet, allergens));
    const dishes = safe.map(d => ({ ...d, etaMinutes: etaMinutes(d.prepMinutes, km, speed) })).filter(d =>
      (!a.diet || dietAllows(d, a.diet)) && d.pricePaise <= (a.max_price ?? Infinity) * 100 &&
      d.spiceLevel >= (a.spice_level ?? 0) && d.etaMinutes <= (a.max_eta ?? Infinity));
    return { ...r, dishes, hiddenForSafety: r.dishes.length - safe.length };
  });
}
const like = (v?: string) => (v ? { contains: v, mode: "insensitive" as const } : undefined);

const service: Service = {
  search: async (u, a) => {
    const city = (await context(u)).city;
    const rows = await pick(u, a, { city: like(a.city ?? city), cuisine: like(a.cuisine), isOpen: true, rating: { gte: a.min_rating } });
    return { restaurants: filterRestaurantsByQuery(rows, a.q).slice(0, 8).map(r => ({ ...r,
      etaMinutes: Math.min(...r.dishes.map(d => d.etaMinutes)),
      dishes: r.dishes.slice(0, 3) })) };
  },
  menu: async (u, a) => {
    const [r] = await pick(u, a, { id: a.restaurant_id, city: (await context(u)).city });
    if (!r) throw Object.assign(new Error("Restaurant not found in your city"), { expose: true });
    return { ...r, restaurantId: r.id, dishes: filterDishesByQuery(r.dishes, a.q) };
  },
  add: async (u, a) => ({ ...(await o.addItem(u, a.dish_id, a.quantity, a.exclude_allergens)), addedDishId: a.dish_id }),
  update: (u, a) => o.setQuantity(u, a.dish_id, a.quantity),
  view: u => o.viewCart(u),
  preview: (u, a) => o.previewOrder(u, { excludeAllergens: a.exclude_allergens,
    maxTotalPaise: a.max_total != null ? Math.floor(a.max_total * 100) : undefined }),
  place: (u, a) => o.placeOrder(u, a.confirmation_id, a.high_value_code),
  track: async (u, a) => {
    const order = await o.trackOrder(u, a.order_id);
    const done = order.status === "CANCELLED";
    return { orderId: order.id, status: order.status, estimatedDelivery: done ? null : order.etaAt, history: order.events };
  },
  cancel: async (u, a) => {
    try { await o.cancelOrder(u, a.order_id); return { cancelled: true }; }
    catch (e: any) { if (e.status !== 409) throw e; return { cancelled: false, reason: e.message }; }
  },
};

export const mcp = Router();
// Stateless: a fresh server per request, so no session can cross users.
mcp.post("/mcp", requireAuth, async (req, res) => {
  const server = buildServer(res.locals.userId, service);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
mcp.all("/mcp", requireAuth, (_req, res) => { res.status(405).set("Allow", "POST").end(); });
