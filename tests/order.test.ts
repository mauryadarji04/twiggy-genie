import { test } from "node:test";
import assert from "node:assert/strict";
import { cartHash, nextStatus, deliveryFeePaise } from "../packages/shared/src/order";
const line = { dishId: "D0001", quantity: 1, pricePaise: 34300 };
test("hash changes with quantity or address", () => {
  const h = cartHash([line], "a", 1);
  assert.notEqual(h, cartHash([{ ...line, quantity: 2 }], "a", 1));
  assert.notEqual(h, cartHash([line], "b", 1));
});
test("lifecycle and fee", () => {
  assert.equal(nextStatus("PLACED"), "ACCEPTED");
  assert.equal(nextStatus("DELIVERED"), undefined);
  assert.equal(nextStatus("CANCELLED"), undefined);
  assert.equal(deliveryFeePaise(1.2), 3500);
});
