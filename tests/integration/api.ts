// Needs a running API and seeded database: npm run test:integration
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prisma } from "../../packages/database/index";

const API = process.env.API_URL ?? "http://localhost:4000";
const load = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, "utf8"));
const R = load("restaurants"), D = load("dishes");
const dishWhere = (open: boolean, f: (d: any) => boolean = () => true) => {
  const ids = new Set(R.filter((r: any) => r.city === "Bengaluru" && r.is_open === open).map((r: any) => r.id));
  return D.find((d: any) => ids.has(d.restaurant_id) && f(d));
};
async function call(method: string, path: string, token: string, body?: unknown) {
  const r = await fetch(`${API}/api${path}`, { method, body: body ? JSON.stringify(body) : undefined,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
  return { status: r.status, body: r.status === 204 ? null : await r.json() as any };
}
const user = async (diet = "nonveg", allergens: string[] = []) =>
  (await call("POST", "/eval/token", "", { diet, allergens, city: "Bengaluru", budget: 5000 })).body.token as string;
const add = (t: string, d: any, quantity = 1) => call("POST", "/cart/items", t, { dishId: d.id, quantity });

test("bad token, empty preview, invalid dish", async () => {
  assert.equal((await call("GET", "/cart", "nope")).status, 401);
  const t = await user();
  assert.equal((await call("POST", "/orders/preview", t)).status, 409);
  assert.equal((await add(t, { id: "D9999" })).status, 404);
});
test("allergen, diet and closed restaurant are blocked", async () => {
  assert.equal((await add(await user("nonveg", ["dairy"]), dishWhere(true, d => d.allergens.includes("dairy")))).status, 422);
  assert.equal((await add(await user("veg"), dishWhere(true, d => d.veg_type === "nonveg"))).status, 422);
  assert.equal((await add(await user(), dishWhere(false))).status, 409);
});
test("confirmation: changed cart, expiry, other user, reuse, cancel by other", async () => {
  const [me, other] = [await user(), await user()], dish = dishWhere(true);
  const preview = async () => (await call("POST", "/orders/preview", me)).body.confirmationId as string;
  const place = (t: string, confirmationId: string) => call("POST", "/orders", t, { confirmationId });
  await add(me, dish);
  const stale = await preview();
  await call("PATCH", `/cart/items/${dish.id}`, me, { quantity: 2 });
  assert.equal((await place(me, stale)).status, 409);
  const old = await preview();
  await prisma.confirmation.update({ where: { id: old }, data: { expiresAt: new Date(0) } });
  assert.equal((await place(me, old)).status, 409);
  const id = await preview();
  assert.equal((await place(other, id)).status, 409);
  const both = await Promise.all([place(me, id), place(me, id)]);
  assert.deepEqual(both.map(r => r.status).sort(), [201, 409]);
  const orderId = both.find(r => r.status === 201)!.body.orderId;
  assert.equal((await call("POST", `/orders/${orderId}/cancel`, other)).status, 404);
  await prisma.$disconnect();
});
test("above ₹2,000 a plain confirmation is not enough", async () => {
  const t = await user(), dish = dishWhere(true, d => d.price >= 150);
  await add(t, dish, 20);
  const { confirmationId } = (await call("POST", "/orders/preview", t)).body;
  assert.equal((await call("POST", "/orders", t, { confirmationId })).status, 409);
});
