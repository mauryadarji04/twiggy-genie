import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { setDefaultResultOrder, setServers } from "node:dns";
import { setDefaultResultOrder as setDefaultResultOrderPromises } from "node:dns/promises";
import { prisma } from "@twiggy/database";
import { routes } from "./routes";
import { voice } from "./voice";
import { chat } from "./chat";
import { mcp } from "./mcpHttp";
import { commerce } from "./commerce";
import { orders, startSimulator } from "./orders";

// Allow custom DNS servers (e.g., DNS_SERVERS=8.8.8.8,8.8.4.4) when local DNS
// refuses to resolve *.neon.tech (common on some corporate/ISP networks).
const dnsEnv = process.env.DNS_SERVERS ?? (process.env.NODE_ENV === "production" ? "" : "8.8.8.8,8.8.4.4");
if (dnsEnv.trim()) {
  try { setServers(dnsEnv.split(",").map(s => s.trim()).filter(Boolean)); } catch { /* ignore invalid DNS config */ }
}
setDefaultResultOrder("ipv4first");
setDefaultResultOrderPromises("ipv4first");

const app = express();
app.set("trust proxy", 1);

// Security headers for all responses.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "default-src 'none'");
  next();
});

// 60 account requests per minute per IP.
const hits = new Map<string, number>();
setInterval(() => hits.clear(), 60_000).unref();
app.use(["/api/auth", "/api/eval"], (req, res, next) => {
  const n = (hits.get(req.ip ?? "") ?? 0) + 1;
  hits.set(req.ip ?? "", n);
  if (n > 60) { res.status(429).json({ error: "Too many requests" }); return; }
  next();
});
app.use(express.json({ limit: "20kb" }));
app.get("/health", async (_req, res) => {
  res.json({ restaurants: await prisma.restaurant.count(), dishes: await prisma.dish.count() });
});
app.use(mcp);
app.use("/api", routes);
app.use("/api", chat);
app.use("/api", voice);
app.use("/api", commerce);
app.use("/api", orders);
startSimulator();
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) { res.status(400).json({ error: "Invalid input", issues: err.issues }); return; }
  const status = err.status ?? 500;
  // Sanitize error before logging to prevent log injection (CWE-117).
  if (status === 500) console.error(String(err.message ?? err).replace(/[\r\n]/g, " "));
  res.status(status).json({ error: status === 500 ? "Server error" : err.expose ? err.message : "Bad request" });
};
app.use(onError);
app.listen(Number(process.env.PORT ?? 4000), () => console.log("API up"));
