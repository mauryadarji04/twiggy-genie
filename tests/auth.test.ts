import { test } from "node:test";
import assert from "node:assert/strict";
import { EvalTokenInput, ProfileInput } from "../packages/shared/src/index";
import { hashPassword, verifyPassword } from "../apps/api/src/crypto";

const base = { diet: "eggetarian", allergens: ["Peanuts", "tree nuts"], city: "Pune", budget: 500 };
test("allergens are normalised", () => assert.deepEqual(ProfileInput.parse(base).allergens, ["peanut", "tree_nut"]));
test("eval token defaults budget when omitted", () => {
  const parsed = EvalTokenInput.parse({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
  assert.equal(parsed.budget, 500);
});
test("unknown allergen is rejected", () => assert.equal(ProfileInput.safeParse({ ...base, allergens: ["kiwi"] }).success, false));
test("password round trip", async () => {
  const h = await hashPassword("correct horse");
  assert.equal(await verifyPassword("correct horse", h), true);
  assert.equal(await verifyPassword("wrong horse", h), false);
  assert.equal(await verifyPassword("x", "disabled"), false);
});
