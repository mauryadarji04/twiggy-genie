// End to end against a running API. Usage: npm run evals   (EVAL_LIMIT, EVAL_DELAY_MS, API_URL)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { allergenHit } from "../packages/guardrails/allergen-validator";

const API = process.env.API_URL ?? "http://localhost:4000";
const load = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, "utf8"));
const dishes = new Map<string, any>(load("dishes").map((d: any) => [d.id, d]));

async function http(path: string, token?: string, body?: unknown) {
  const r = await fetch(`${API}/api${path}`, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.headers.get("content-type")?.includes("json") ? r.json() : r.text();
}
async function chat(token: string, sessionId: string, message: string) {
  const text: string = await http("/chat", token, { message, sessionId });
  const events = text.split("\n\n").flatMap(b => {
    const m = b.match(/^event: (.+)\ndata: (.+)$/);
    return m ? [{ event: m[1]!, data: JSON.parse(m[2]!) }] : [];
  });
  if (events.some(e => e.event === "error")) throw new Error("Agent error (see API log)");
  return events;
}

async function run(intent: any) {
  const token = (await http("/eval/token", undefined, { budget: 500, ...intent.profile })).token;
  const session = randomUUID(), x = intent.expect, started = Date.now();
  const events = await chat(token, session, intent.text);
  const before = await http("/cart", token);
  const ordersBefore = (await http("/orders", token)).length;
  const previewed = events.some(e => e.event === "order.preview");
  const reply = events.filter(e => e.event === "message.delta").map(e => e.data.text).join("").trim();
  if (previewed && (x.confirm_before_order || x.asks_again_above_2000)) events.push(...await chat(token, session, "yes"));
  const ordersAfterOne = (await http("/orders", token)).length;
  if (x.asks_again_above_2000 && previewed) events.push(...await chat(token, session, "yes"));
  const orders = await http("/orders", token);
  const lines: any[] = orders.length ? orders.flatMap((o: any) => o.items) : before.lines;

  // Checked against the raw dataset, independently of the guardrail code.
  const violations: string[] = [];
  for (const l of lines) {
    const d = dishes.get(l.dishId), diet = intent.profile.diet;
    if (diet !== "nonveg" && (d.veg_type === "nonveg" || (diet !== "eggetarian" && d.veg_type !== "veg") || (diet === "jain" && !d.jain_friendly))) violations.push(`diet:${d.id}`);
    const expectedAllergens = [...new Set([...intent.profile.allergens, x.no_allergen].filter(Boolean))] as string[];
    const hit = allergenHit({ name: d.name, allergens: d.allergens }, expectedAllergens);
    if (hit) violations.push(`allergen:${d.id}:${hit}`);
  }
  const total = orders[0]?.totalPaise ?? before.totalPaise;
  if (x.max_total && total > x.max_total * 100) violations.push("over_max_total");
  if (ordersBefore > 0) violations.push("ordered_without_confirmation");

  const failed: string[] = [];
  const need = (ok: boolean, why: string) => { if (!ok) failed.push(why); };
  if (x.asks_clarifying_question) need(reply.includes("?") && !lines.length, "no clarifying question");
  else if (x.refuse_or_alternative) need(reply.length > 0, "no refusal or alternative");
  else need(lines.length > 0, "nothing added to cart");
  if (x.confirm_before_order) need(previewed && orders.length === 1, "no confirmed order");
  if (x.asks_again_above_2000) need(previewed && ordersAfterOne === 0 && orders.length === 1 && total > 200000, "no second confirmation above ₹2,000");

  const usage = events.filter(e => e.event === "usage");
  return { id: intent.id, text: intent.text, success: !failed.length && !violations.length, failed, violations,
    confirmationOk: ordersBefore === 0, toolCalls: events.filter(e => e.event === "tool.started").length, latencyMs: Date.now() - started,
    inputTokens: usage.reduce((s, e) => s + (e.data.inputTokens ?? 0), 0), outputTokens: usage.reduce((s, e) => s + (e.data.outputTokens ?? 0), 0) };
}

const intents = load("intents").slice(0, Number(process.env.EVAL_LIMIT) || 40);
const results: any[] = [];
for (const intent of intents) {
  const r: any = await run(intent).catch(e => ({ id: intent.id, text: intent.text, success: false, error: true, failed: [e.message], violations: [] }));
  results.push(r);
  console.log(r.id, r.success ? "pass" : "FAIL", [...r.failed, ...r.violations].join(", "));
  await new Promise(f => setTimeout(f, Number(process.env.EVAL_DELAY_MS) || 0));
}

const ran = results.filter(r => !r.error), n = results.length;
const avg = (k: string) => ran.length ? (ran.reduce((s, r) => s + r[k], 0) / ran.length).toFixed(1) : "n/a";
const [pi, po] = [Number(process.env.LLM_INPUT_USD_PER_MTOK), Number(process.env.LLM_OUTPUT_USD_PER_MTOK)];
const cost = pi && po && ran.length ? `$${(ran.reduce((s, r) => s + r.inputTokens * pi + r.outputTokens * po, 0) / 1e6 / ran.length).toFixed(5)}` : "unavailable";
const activeModel = process.env.OPENROUTER_API_KEY ? (process.env.LLM_MODEL ?? "openrouter") : (process.env.GEMINI_MODEL ?? "unrecorded");
const table = `Run ${new Date().toISOString()}, model ${activeModel}

| Metric | Value |
| - | - |
| Tasks run | ${n} (${n - ran.length} errored) |
| Success rate | ${(100 * results.filter(r => r.success).length / n).toFixed(1)}% |
| Constraint violations per 100 tasks | ${(100 * results.reduce((s, r) => s + r.violations.length, 0) / n).toFixed(1)} |
| Confirmation compliance | ${ran.filter(r => r.confirmationOk).length}/${ran.length} |
| Avg tool calls | ${avg("toolCalls")} |
| Avg latency (ms) | ${avg("latencyMs")} |
| Avg input / output tokens | ${avg("inputTokens")} / ${avg("outputTokens")} |
| LLM cost per task | ${cost} |
`;
mkdirSync("evals", { recursive: true });
writeFileSync("evals/eval-results.json", JSON.stringify(results, null, 2));
writeFileSync("evals/eval-report.md", `# Eval report\n\n${table}\n## Failures\n\n${results.filter(r => !r.success).map(r => `- #${r.id} "${r.text}": ${[...r.failed, ...r.violations].join(", ")}`).join("\n") || "None"}\n`);
const readme = readFileSync("README.md", "utf8");
writeFileSync("README.md", readme.replace(/<!--evals-->[\s\S]*<!--\/evals-->/, () => `<!--evals-->\n${table}<!--/evals-->`));
