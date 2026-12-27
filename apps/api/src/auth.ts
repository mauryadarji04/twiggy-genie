import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "@twiggy/database";

const secret = process.env.JWT_SECRET ?? "";
if (secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");

export const issueToken = (userId: string) => jwt.sign({}, secret, { subject: userId, expiresIn: "30d", algorithm: "HS256" });
// Also used by the MCP server in a later phase.
export async function userFromToken(token: string) {
  try {
    const { sub } = jwt.verify(token, secret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    const user = sub ? await prisma.user.findUnique({ where: { id: sub }, select: { id: true } }) : null;
    return user?.id ?? null;
  } catch (e) {
    if (e instanceof jwt.JsonWebTokenError) return null;
    throw e;
  }
}
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const userId = token ? await userFromToken(token) : null;
  if (!userId) { res.status(401).json({ error: "Invalid or expired token" }); return; }
  res.locals.userId = userId; // the only source of identity
  next();
};
