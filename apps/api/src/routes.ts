import { randomUUID } from "node:crypto";
import { Router } from "express";
import { prisma } from "@twiggy/database";
import { AddressInput, Credentials, EvalTokenInput, ProfileInput, SignupInput, UpdateInput } from "@twiggy/shared";
import { issueToken, requireAuth } from "./auth";
import { hashPassword, verifyPassword } from "./crypto";

// Sentinel value stored for eval users who must never be able to log in via password.
// bcrypt.compare always returns false for this value because it is not a valid bcrypt hash.
const EVAL_PASSWORD_SENTINEL = "$eval$cannot-log-in$";

export const routes = Router();
const toProfile = ({ budget, ...p }: ReturnType<typeof ProfileInput.parse>) => ({ ...p, budgetPaise: budget * 100 });

routes.post("/auth/signup", async (req, res) => {
  const { email, password, profile, address } = SignupInput.parse(req.body);
  const passwordHash = await hashPassword(password);
  try {
    const user = await prisma.user.create({ data: { email, passwordHash,
      profile: { create: toProfile(profile) }, addresses: { create: address } } });
    res.status(201).json({ token: issueToken(user.id) });
  } catch (e: any) {
    if (e.code !== "P2002") throw e;
    res.status(409).json({ error: "Email already registered" });
  }
});

routes.post("/auth/login", async (req, res) => {
  const { email, password } = Credentials.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    res.status(401).json({ error: "Wrong email or password" }); return;
  }
  res.json({ token: issueToken(user.id) });
});

// Contract endpoint for the automated tests: fresh user on every call.
routes.post("/eval/token", async (req, res) => {
  const profile = EvalTokenInput.parse(req.body);
  const centre = await prisma.restaurant.aggregate({ where: { city: profile.city }, _avg: { lat: true, lng: true } });
  const { lat, lng } = centre._avg;
  if (lat == null || lng == null) { res.status(503).json({ error: "Database not seeded" }); return; }
  const user = await prisma.user.create({ data: {
    email: `eval-${randomUUID()}@twiggy.test`, passwordHash: EVAL_PASSWORD_SENTINEL,
    profile: { create: toProfile(profile) },
    addresses: { create: { line: `Central ${profile.city}`, lat, lng } } } });
  res.json({ token: await issueToken(user.id) });
});

routes.get("/me", requireAuth, async (_req, res) => {
  res.json(await prisma.user.findUnique({ where: { id: res.locals.userId },
    select: { email: true, profile: true, addresses: true } }));
});

routes.put("/me", requireAuth, async (req, res) => {
  const { profile } = UpdateInput.parse(req.body);
  await prisma.profile.update({ where: { userId: res.locals.userId }, data: toProfile(profile) });
  res.json({ ok: true });
});

routes.get("/me/addresses", requireAuth, async (_req, res) => {
  res.json(await prisma.address.findMany({ where: { userId: res.locals.userId }, orderBy: { createdAt: "desc" } }));
});
routes.post("/me/addresses", requireAuth, async (req, res) => {
  const address = AddressInput.parse(req.body);
  res.status(201).json(await prisma.address.create({ data: { ...address, userId: res.locals.userId } }));
});
routes.delete("/me/addresses/:id", requireAuth, async (req, res) => {
  const userId: string = res.locals.userId;
  if (await prisma.address.count({ where: { userId } }) <= 1) { res.status(409).json({ error: "Keep at least one address" }); return; }
  const { count } = await prisma.address.deleteMany({ where: { id: String(req.params.id), userId } });
  res.status(count ? 204 : 404).end();
});
