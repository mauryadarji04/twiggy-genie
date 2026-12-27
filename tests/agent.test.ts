import { test } from "node:test";
import assert from "node:assert/strict";
import { isYes, runTurn, type Session } from "../packages/agent/src/index";

test("only an explicit yes counts", () => {
  assert.ok(isYes("Yes, place the order!"));
  for (const t of ["ok", "yes but add one more", "order food", "no"]) assert.equal(isYes(t), false);
});
test("above ₹2,000 needs two yeses before place_order", async () => {
  const calls: any[] = [];
  const session: Session = { turns: [], pending: { id: "c1", highValue: true } };
  const deps = { tools: [], model: null as any, emit: () => {},
    call: async (name: string, args: any) => { calls.push([name, args]); if (!args.high_value_code) throw new Error("send high_value_code abc"); return { orderId: "o1", totalPaise: 250000, etaMinutes: 30 }; } };
  await runTurn(session, "yes", deps);
  assert.equal(calls.length, 0);
  await runTurn(session, "yes", deps);
  assert.deepEqual(calls, [["place_order", { confirmation_id: "c1" }], ["place_order", { confirmation_id: "c1", high_value_code: "abc" }]]);
  assert.equal(session.pending, undefined);
});
