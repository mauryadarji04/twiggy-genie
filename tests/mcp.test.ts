import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../apps/api/src/mcp";

test("tools: list, structured output, strict input, user identity", async () => {
  const seen: string[] = [];
  const view = async (u: string) => { seen.push(u); return { lines: [], totalPaise: 0, secret: "x" }; };
  const [a, z] = InMemoryTransport.createLinkedPair();
  await buildServer("user-1", { view } as any).connect(z);
  const client = new Client({ name: "t", version: "1" });
  await client.connect(a);
  assert.equal((await client.listTools()).tools.length, 9);
  const ok: any = await client.callTool({ name: "view_cart", arguments: {} });
  assert.deepEqual(ok.structuredContent, { lines: [], totalPaise: 0 });
  const bad: any = await client.callTool({ name: "view_cart", arguments: { userId: "user-2" } }).catch(() => ({ isError: true }));
  assert.equal(bad.isError, true);
  assert.deepEqual(seen, ["user-1"]);
});
