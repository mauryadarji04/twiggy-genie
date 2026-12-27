import { Router } from "express";
import { z } from "zod";
import { google } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { runTurn, type Session } from "../../../packages/agent/src/index";
import { prisma } from "@twiggy/database";
import { requireAuth } from "./auth";

process.env.GOOGLE_GENERATIVE_AI_API_KEY ||= process.env.GEMINI_API_KEY;

// Resolve which LLM to use.
// Priority: OPENROUTER_API_KEY > GEMINI_API_KEY.
// Set OPENROUTER_API_KEY and LLM_MODEL in .env to use OpenRouter (free tier: https://openrouter.ai/models?q=free).
function resolveModel() {
  if (process.env.OPENROUTER_API_KEY) {
    const modelId = process.env.LLM_MODEL ?? "openrouter/free";
    const openrouter = createOpenAI({ baseURL: "https://openrouter.ai/api/v1", apiKey: process.env.OPENROUTER_API_KEY });
    // OpenRouter implements Chat Completions (/v1/chat/completions), not OpenAI's Responses API.
    return { model: openrouter.chat(modelId), name: modelId };
  }
  const modelId = process.env.GEMINI_MODEL ?? "";
  return { model: google(modelId), name: modelId };
}

const sessions = new Map<string, Session>(); // in memory: lost on restart
const busy = new Set<string>();
export const chat = Router();

chat.get("/conversations", requireAuth, async (_req, res) => {
  const rows = await prisma.conversation.findMany({ where: { userId: res.locals.userId, messages: { some: {} } },
    orderBy: { createdAt: "desc" }, take: 20, include: { messages: { orderBy: { createdAt: "asc" }, take: 1 } } });
  res.json(rows.map(r => ({ id: r.id, title: r.messages[0]!.content.slice(0, 40) })));
});
chat.get("/conversations/:id", requireAuth, async (req, res) => {
  res.json(await prisma.message.findMany({ orderBy: { createdAt: "asc" },
    where: { conversationId: String(req.params.id), conversation: { userId: res.locals.userId } } }));
});

// Pushes order status changes; the database is polled so it works with any number of writers.
chat.get("/events", requireAuth, (req, res) => {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform" });
  res.flushHeaders();
  let since = new Date();
  const timer = setInterval(async () => {
    try {
      const rows = await prisma.orderEvent.findMany({ where: { at: { gt: since }, order: { userId: res.locals.userId } }, orderBy: { at: "asc" } });
      for (const r of rows) { since = r.at; res.write(`event: order.status_changed\ndata: ${JSON.stringify({ orderId: r.orderId, status: r.status })}\n\n`); }
      res.write(": ping\n\n");
    } catch (e) { console.error(e); }
  }, 3000);
  res.on("close", () => clearInterval(timer));
});

chat.post("/chat", requireAuth, async (req, res) => {
  const { message, sessionId } = z.object({ message: z.string().min(1).max(1000), sessionId: z.string().min(1).max(64) }).parse(req.body);
  const key = `${res.locals.userId}:${sessionId}`;
  const hasLlm = Boolean(process.env.OPENROUTER_API_KEY || (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL));
  if (!hasLlm) { res.status(503).json({ error: "No LLM configured: set OPENROUTER_API_KEY or both GEMINI_API_KEY and GEMINI_MODEL" }); return; }
  if (busy.has(key)) { res.status(409).json({ error: "Still working on your last message" }); return; }
  busy.add(key);
  res.setHeader("content-type", "text/event-stream");
  res.setHeader("cache-control", "no-cache, no-transform");
  res.flushHeaders();
  // Event names come from a fixed internal map, never from user input.
  // Data is always JSON.stringify'd so no raw user text reaches the wire unescaped.
  const send = (event: string, data: object) =>
    res.write(`event: ${event.replace(/[\r\n]/g, "_")}\ndata: ${JSON.stringify(data)}\n\n`);
  const names: Record<string, string> = { text: "message.delta", "tool-call": "tool.started", "tool-result": "tool.completed", preview: "order.preview", error: "error", usage: "usage" };
  let reply = "";
  const emit = (e: any) => {
    if (e.type === "text") reply += e.text;
    send(names[e.type]!, e);
    if (e.status === "ok" && ["add_to_cart","update_cart_item"].includes(e.name)) send("cart.updated", {});
    if (e.status === "ok" && e.name === "place_order") send("order.placed", e.result);
  };
  const client = new Client({ name: "genie", version: "1.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${process.env.PORT ?? 4000}/mcp`),
      { requestInit: { headers: { authorization: req.headers.authorization! } } }));
    const userId: string = res.locals.userId;
    const saved = await prisma.conversation.upsert({ where: { id: sessionId }, create: { id: sessionId, userId }, update: {},
      include: { messages: { orderBy: { createdAt: "asc" } } } });
    if (saved.userId !== userId) throw new Error("Conversation belongs to another user");
    // After a restart, context is rebuilt from saved text; a pending confirmation is not.
    const session: Session = sessions.get(key) ?? { turns: saved.messages.map(m => [{ role: m.role as "user" | "assistant", content: m.content }]) };
    sessions.set(key, session);
    const { model } = resolveModel();
    await runTurn(session, message, { emit, model, tools: (await client.listTools()).tools,
      call: async (name, args) => {
        const r: any = await client.callTool({ name, arguments: args });
        if (r.isError) throw new Error(r.content?.[0]?.text ?? "Tool failed");
        return r.structuredContent;
      } });
    const now = Date.now();
    await prisma.message.createMany({ data: [{ conversationId: sessionId, role: "user", content: message, createdAt: new Date(now) },
      { conversationId: sessionId, role: "assistant", content: reply || "(no reply)", createdAt: new Date(now + 1) }] });
  } catch (e) {
    console.error(e);
    emit({ type: "error", message: "Genie hit a problem. Please try again." });
  } finally {
    busy.delete(key);
    await client.close().catch(() => {});
    send("message.completed", {});
    res.end();
  }
});
