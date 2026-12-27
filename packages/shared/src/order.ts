import { createHash } from "node:crypto";
export { HIGH_VALUE_PAISE } from "../../guardrails/index";
import { HIGH_VALUE_PAISE } from "../../guardrails/index";
export const CONFIRM_TTL_MS = 5 * 60_000;
export const deliveryFeePaise = (km: number) => 2500 + Math.ceil(km) * 500; // ₹25 + ₹5 per started km
export const FLOW = ["PLACED","ACCEPTED","PREPARING","OUT_FOR_DELIVERY","DELIVERED"] as const;
export const CANCELLABLE = ["PLACED","ACCEPTED"] as const;
export const nextStatus = (s: string) => { const i = FLOW.indexOf(s as any); return i < 0 ? undefined : FLOW[i + 1]; };
export const cartHash = (lines: { dishId: string; quantity: number; pricePaise: number }[], addressId: string, totalPaise: number) =>
  createHash("sha256").update(JSON.stringify([
    lines.map(l => [l.dishId, l.quantity, l.pricePaise]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    addressId, totalPaise])).digest("hex");
