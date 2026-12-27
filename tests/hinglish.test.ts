import { test } from "node:test";
import assert from "node:assert/strict";
import { statedAllergens, statedBudget } from "../packages/guardrails/index";
import { isYes } from "../packages/agent/src/index";
test("Hinglish limits", () => {
  assert.equal(statedBudget("Bhai 300 ke andar kuch teekha veg mein dikhao"), 300);
  assert.equal(statedBudget("₹300 के अंदर कुछ तीखा"), 300);
  assert.deepEqual(statedAllergens("peanut mat daalna"), ["peanut"]);
  assert.deepEqual(statedAllergens("मूंगफली नहीं चाहिए"), ["peanut"]);
  assert.deepEqual(statedAllergens("bina anda"), ["egg"]);
  assert.deepEqual(statedAllergens("kaju mat daalo"), ["tree_nut"]);
});
test("spoken yes is exact", () => {
  for (const t of ["haan", "हाँ।", "जी हाँ"]) assert.ok(isYes(t), t);
  for (const t of ["haan lekin ek aur", "हाँ पर रुको", "nahi"]) assert.equal(isYes(t), false, t);
});
