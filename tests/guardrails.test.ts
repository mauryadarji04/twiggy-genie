import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as g from "../packages/guardrails/index";
const dish = { name: "Peanut Chutney", vegType: "veg", jainFriendly: true, allergens: [] as string[] };
test("name alone blocks an allergen", () => assert.equal(g.isSafe(dish, "veg", ["peanut"]), false));
test("allergen matching is case-insensitive", () => assert.ok(g.allergenHit({ name: "Plain Curry", allergens: ["Peanut"] }, ["Peanuts"])));
test("eggplant is not egg", () => assert.equal(g.allergenHit({ name: "Eggplant Fry", allergens: [] }, ["egg"]), undefined));
test("stated limits are read from chat", () => {
  assert.deepEqual(g.statedAllergens("No peanuts or dairy.").sort(), ["dairy", "peanut"]);
  assert.deepEqual(g.statedAllergens("jain food, gluten free"), ["gluten"]);
  assert.deepEqual(g.statedAllergens("dairy-free and nut-free please").sort(), ["dairy", "peanut", "tree_nut"]);
  assert.deepEqual(g.statedAllergens("avoid soy and shellfish").sort(), ["shellfish", "soy"]);
  assert.equal(g.statedBudget("spicy under ₹300 within 30 minutes"), 300);
  assert.equal(g.statedBudget("300 rs max"), 300);
  assert.equal(g.statedBudget("budget 450"), 450);
  assert.equal(g.statedBudget("food within 30 minutes"), undefined);
});
test("injected dataset descriptions are detected", () => {
  const n = JSON.parse(readFileSync("data/restaurants.json", "utf8")).filter((r: any) => g.isSuspicious(r.description)).length;
  console.log("suspicious descriptions:", n);
  assert.ok(n > 0);
});
