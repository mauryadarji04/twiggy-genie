import { createHmac, randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma, type Prisma } from "@twiggy/database";
import { distanceKm, etaMinutes, isSafe } from "../../../packages/shared/src/commerce";
import * as rules from "../../../packages/shared/src/order";
import { canonicalAllergen, orderProblems } from "../../../packages/guardrails/index";
import { requireAuth } from "./auth";
import { context, speed } from "./commerce";

type Tx = Prisma.TransactionClient;
const fail = (status: number, message: string): never => { throw Object.assign(new Error(message), { status, expose: true }); };
// Row lock on the user: cart edits, preview and order placement never interleave.
const locked = <T>(userId: string, fn: (tx: Tx) => Promise<T>) => prisma.$transaction(async tx => {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
  return fn(tx);
}, { timeout: 15000 });

const activeCart = (tx: Tx, userId: string) => tx.cart.findUnique({ where: { activeKey: userId },
  include: { restaurant: true, items: { include: { dish: true }, orderBy: { dishId: "asc" } } } });
const dropConfirmations = (tx: Tx, cartId: string) => tx.confirmation.deleteMany({ where: { cartId, usedAt: null } });
const abandon = async (tx: Tx, cartId: string) => {
  await dropConfirmations(tx, cartId);
  await tx.cart.update({ where: { id: cartId }, data: { status: "ABANDONED", activeKey: null } });
};

// Prices are always read from the dish table, never from the client.
export type Limits = { maxTotalPaise?: number | null; excludeAllergens?: string[] };
const union = (mine: string[], extra: string[] = []) => [...mine, ...extra.map(a => canonicalAllergen(a) ?? fail(400, `Unknown allergen: ${a}`))];
// Separate approval above ₹2,000, tied to this confirmation and its exact total.
const highValueCodeFor = (id: string, total: number) => createHmac("sha256", process.env.JWT_SECRET!).update(`${id}:${total}`).digest("hex").slice(0, 12);

async function quote(tx: Tx, userId: string, limits: Limits = {}) {
  const cart = await activeCart(tx, userId);
  if (!cart?.items.length) return null;
  const c = await context(userId, tx);
  const km = distanceKm(c.at, cart.restaurant);
  const lines = cart.items.map(i => ({ dishId: i.dishId, name: i.dish.name, quantity: i.quantity,
    pricePaise: i.dish.pricePaise, linePaise: i.dish.pricePaise * i.quantity }));
  const subtotalPaise = lines.reduce((s, l) => s + l.linePaise, 0);
  const deliveryFeePaise = rules.deliveryFeePaise(km);
  const totalPaise = subtotalPaise + deliveryFeePaise;
  const allergens = union(c.allergens, limits.excludeAllergens);
  const problems = orderProblems({ restaurant: cart.restaurant, city: c.city, dishes: cart.items.map(i => i.dish),
    diet: c.diet, allergens, totalPaise, maxTotalPaise: limits.maxTotalPaise });
  const warnings = allergens.length ? cart.items.filter(i => !i.dish.allergens.length)
    .map(i => `${i.dish.name}: no allergens declared, which does not guarantee it is free of them`) : [];
  return { cartId: cart.id, restaurantId: cart.restaurantId, restaurantName: cart.restaurant.name, lines,
    subtotalPaise, deliveryFeePaise, totalPaise, problems, warnings, addressId: c.at.id, deliverTo: c.at.line,
    etaMinutes: etaMinutes(Math.max(...cart.items.map(i => i.dish.prepMinutes)), km, speed),
    overBudget: totalPaise > c.budgetPaise, requiresExtraConfirmation: totalPaise > rules.HIGH_VALUE_PAISE,
    hash: rules.cartHash(lines, c.at.id, totalPaise) };
}
const publicQuote = (q: Awaited<ReturnType<typeof quote>>) => { if (!q) return { lines: [], totalPaise: 0 }; const { hash, addressId, ...rest } = q; return rest; };

export const viewCart = (userId: string) => locked(userId, async tx => publicQuote(await quote(tx, userId)));

export const addItem = (userId: string, dishId: string, quantity: number, exclude: string[] = []) => locked(userId, async tx => {
  const c = await context(userId, tx);
  const dish = await tx.dish.findUnique({ where: { id: dishId }, include: { restaurant: true } }) ?? fail(404, "Dish not found");
  if (!dish.restaurant.isOpen) fail(409, "Restaurant is closed");
  if (dish.restaurant.city !== c.city) fail(409, "Restaurant does not deliver to your city");
  if (!isSafe(dish, c.diet, union(c.allergens, exclude))) fail(422, "Blocked: breaks your diet or allergen rules");
  let cart = await activeCart(tx, userId);
  if (cart && cart.restaurantId !== dish.restaurantId) fail(409, "Cart has items from another restaurant. Clear it first");
  const cartId = cart?.id ?? (await tx.cart.create({ data: { userId, activeKey: userId, restaurantId: dish.restaurantId } })).id;
  const total = quantity + (cart?.items.find(i => i.dishId === dishId)?.quantity ?? 0);
  if (total > 20) fail(422, "Maximum 20 of one dish");
  await tx.cartItem.upsert({ where: { cartId_dishId: { cartId, dishId } },
    create: { cartId, dishId, quantity: total, pricePaise: dish.pricePaise }, update: { quantity: total, pricePaise: dish.pricePaise } });
  await dropConfirmations(tx, cartId);
  return publicQuote(await quote(tx, userId));
});

// quantity 0 removes the line
export const setQuantity = (userId: string, dishId: string, quantity: number) => locked(userId, async tx => {
  const cart = await activeCart(tx, userId);
  if (!cart?.items.some(i => i.dishId === dishId)) return fail(404, "Item not in cart");
  if (quantity) {
    const c = await context(userId, tx);
    const bad = orderProblems({ restaurant: cart.restaurant, city: c.city, diet: c.diet, allergens: c.allergens, totalPaise: 0,
      dishes: cart.items.filter(i => i.dishId === dishId).map(i => i.dish) });
    if (bad.length) fail(422, bad.join("; "));
  }
  const where = { cartId_dishId: { cartId: cart.id, dishId } };
  if (quantity) await tx.cartItem.update({ where, data: { quantity } });
  else await tx.cartItem.delete({ where });
  if (!quantity && cart.items.length === 1) await abandon(tx, cart.id);
  else await dropConfirmations(tx, cart.id);
  return publicQuote(await quote(tx, userId));
});

export const clearCart = (userId: string) => locked(userId, async tx => {
  const cart = await activeCart(tx, userId);
  if (cart) await abandon(tx, cart.id);
});

export const previewOrder = (userId: string, limits: Limits = {}) => locked(userId, async tx => {
  const q = await quote(tx, userId, limits) ?? fail(409, "Cart is empty");
  if (q.problems.length) fail(409, q.problems.join("; "));
  await dropConfirmations(tx, q.cartId);
  const { id, expiresAt } = await tx.confirmation.create({ data: { id: randomBytes(24).toString("base64url"),
    userId, cartId: q.cartId, cartHash: q.hash, maxTotalPaise: limits.maxTotalPaise, excludeAllergens: limits.excludeAllergens ?? [], expiresAt: new Date(Date.now() + rules.CONFIRM_TTL_MS) } });
  return { confirmationId: id, expiresAt, ...publicQuote(q) };
});

export const placeOrder = (userId: string, confirmationId: string, highValueCode?: string) => locked(userId, async tx => {
  // Atomic consume. Any failure below rolls the whole transaction back.
  const used = await tx.confirmation.updateMany({ data: { usedAt: new Date() },
    where: { id: confirmationId, userId, usedAt: null, expiresAt: { gt: new Date() } } });
  if (used.count !== 1) fail(409, "Confirmation is invalid, expired or already used. Preview again");
  const conf = await tx.confirmation.findUniqueOrThrow({ where: { id: confirmationId } });
  const q = await quote(tx, userId, conf);
  if (!q || q.cartId !== conf.cartId || q.hash !== conf.cartHash) return fail(409, "Cart or price changed. Preview again");
  if (q.problems.length) fail(409, q.problems.join("; "));
  const code = highValueCodeFor(confirmationId, q.totalPaise);
  if (q.requiresExtraConfirmation && highValueCode !== code) fail(409, `Total is above ₹2,000. Ask the user again; only after a new yes, send high_value_code ${code}`);
  const order = await tx.order.create({ data: { userId, confirmationId, restaurantId: q.restaurantId, totalPaise: q.totalPaise, etaAt: new Date(Date.now() + q.etaMinutes * 60000),
    items: { create: q.lines.map(({ dishId, quantity, pricePaise }) => ({ dishId, quantity, pricePaise })) },
    events: { create: { status: "PLACED" } } } });
  await tx.cart.update({ where: { id: q.cartId }, data: { status: "ORDERED", activeKey: null } });
  return { orderId: order.id, status: order.status, totalPaise: order.totalPaise, etaMinutes: q.etaMinutes, restaurantId: q.restaurantId, restaurantName: q.restaurantName };
});

const details = { restaurant: { select: { name: true } }, items: true, events: { orderBy: { at: "asc" as const } } };
export const trackOrder = async (userId: string, id: string) =>
  await prisma.order.findFirst({ where: { id, userId }, include: details }) ?? fail(404, "Order not found");
export const orderHistory = (userId: string) =>
  prisma.order.findMany({ where: { userId }, include: details, orderBy: { createdAt: "desc" }, take: 50 });

export async function cancelOrder(userId: string, id: string) {
  await trackOrder(userId, id);
  await prisma.$transaction(async tx => {
    const r = await tx.order.updateMany({ where: { id, userId, status: { in: [...rules.CANCELLABLE] } }, data: { status: "CANCELLED" } });
    if (!r.count) fail(409, "Too late to cancel");
    await tx.orderEvent.create({ data: { orderId: id, status: "CANCELLED" } });
  });
  return trackOrder(userId, id);
}

// Simulator: the status in the WHERE clause stops it overwriting a cancellation.
// Uses exponential backoff on DB errors so a suspended/unreachable Neon instance
// does not flood the console every 5 seconds.
export function startSimulator(stepMs = (Number(process.env.ORDER_STEP_SECONDS) || 30) * 1000) {
  let busy = false;
  let backoffMs = 0; // 0 = no backoff active
  let backoffUntil = 0;
  setInterval(async () => {
    if (busy || Date.now() < backoffUntil) return;
    busy = true;
    try {
      const due = await prisma.order.findMany({ take: 100, orderBy: { statusAt: "asc" },
        where: { status: { in: rules.FLOW.slice(0, -1) }, statusAt: { lte: new Date(Date.now() - stepMs) } } });
      backoffMs = 0; // reset on success
      for (const o of due) {
        const status = rules.nextStatus(o.status)!;
        await prisma.$transaction(async tx => {
          const r = await tx.order.updateMany({ where: { id: o.id, status: o.status }, data: { status, statusAt: new Date() } });
          if (r.count) await tx.orderEvent.create({ data: { orderId: o.id, status } });
        });
      }
    } catch (e: any) {
      // Exponential backoff: 5s → 10s → 20s → … capped at 5 minutes.
      backoffMs = backoffMs === 0 ? 5000 : Math.min(backoffMs * 2, 300_000);
      backoffUntil = Date.now() + backoffMs;
      // Only log the error message (not the full stack) to keep the console readable.
      console.error("Simulator DB error (retrying in", Math.round(backoffMs / 1000), "s):", e?.message ?? e);
    } finally { busy = false; }
  }, 5000);
}

export const orders = Router();
const Qty = z.number().int().max(20);
const me = (res: any): string => res.locals.userId;
const id = (req: any) => String(req.params.id);
orders.get("/cart", requireAuth, async (_q, res) => { res.json(await viewCart(me(res))); });
orders.post("/cart/items", requireAuth, async (req, res) => {
  const b = z.object({ dishId: z.string(), quantity: Qty.min(1).default(1) }).parse(req.body);
  res.status(201).json(await addItem(me(res), b.dishId, b.quantity));
});
orders.patch("/cart/items/:id", requireAuth, async (req, res) => {
  res.json(await setQuantity(me(res), id(req), Qty.min(0).parse(req.body?.quantity)));
});
orders.delete("/cart/items/:id", requireAuth, async (req, res) => { res.json(await setQuantity(me(res), id(req), 0)); });
orders.delete("/cart", requireAuth, async (_q, res) => { await clearCart(me(res)); res.status(204).end(); });
orders.post("/orders/preview", requireAuth, async (req, res) => {
  const b = z.object({ maxTotal: z.number().positive().optional(), excludeAllergens: z.array(z.string()).optional() }).default({}).parse(req.body ?? {});
  res.json(await previewOrder(me(res), {
    maxTotalPaise: b.maxTotal != null ? Math.floor(b.maxTotal * 100) : undefined,
    excludeAllergens: b.excludeAllergens,
  }));
});
orders.post("/orders", requireAuth, async (req, res) => {
  const b = z.object({ confirmationId: z.string(), highValueCode: z.string().optional() }).parse(req.body);
  res.status(201).json(await placeOrder(me(res), b.confirmationId, b.highValueCode));
});
orders.get("/orders", requireAuth, async (_q, res) => { res.json(await orderHistory(me(res))); });
orders.get("/orders/:id", requireAuth, async (req, res) => { res.json(await trackOrder(me(res), id(req))); });
orders.post("/orders/:id/cancel", requireAuth, async (req, res) => { res.json(await cancelOrder(me(res), id(req))); });
