import { createHash, randomUUID } from "node:crypto";
import { violations, type Dish, type Profile } from "./guardrails.ts";

export const HIGH_VALUE = 2000;
const TTL_MS = 10 * 60_000;

export interface Line { dish: Dish; qty: number }
export interface Cart { userId: string; address: string; lines: Line[] }
interface Pending { userId: string; hash: string; expires: number }
const pending = new Map<string, Pending>(); // move to a DB table with atomic delete

export function check(p: Profile, c: Cart, isOpen: (id: string) => boolean) {
  if (!c.lines.length) throw new Error("EMPTY_CART");
  if (new Set(c.lines.map(l => l.dish.restaurantId)).size > 1)
    throw new Error("MULTIPLE_RESTAURANTS");
  for (const { dish, qty } of c.lines) {
    if (!Number.isInteger(qty) || qty < 1) throw new Error("BAD_QUANTITY");
    if (!isOpen(dish.restaurantId)) throw new Error("RESTAURANT_CLOSED");
    const v = violations(p, dish);
    if (v.length) throw new Error(`BLOCKED ${dish.name}: ${v.join(", ")}`);
  }
  return c.lines.reduce((s, l) => s + l.dish.price * l.qty, 0);
}

const hashCart = (c: Cart) => createHash("sha256").update(JSON.stringify([
  c.address,
  c.lines.map(l => [l.dish.id, l.qty, l.dish.price]).sort(),
])).digest("hex");

export function previewOrder(p: Profile, c: Cart, isOpen: (id: string) => boolean, now = Date.now()) {
  const total = check(p, c, isOpen);
  const confirmationId = randomUUID();
  pending.set(confirmationId, { userId: c.userId, hash: hashCart(c), expires: now + TTL_MS });
  return { confirmationId, total, overBudget: total > p.budget, highValue: total > HIGH_VALUE };
}

export function confirmOrder(
  id: string, p: Profile, c: Cart, isOpen: (id: string) => boolean,
  ackHighValue = false, now = Date.now(),
) {
  const x = pending.get(id);
  if (!x || x.userId !== c.userId) throw new Error("INVALID_CONFIRMATION");
  if (x.expires <= now) { pending.delete(id); throw new Error("EXPIRED_CONFIRMATION"); }
  if (x.hash !== hashCart(c)) throw new Error("CART_CHANGED");
  const total = check(p, c, isOpen); // profile or opening status may have changed
  if (total > HIGH_VALUE && !ackHighValue) throw new Error("HIGH_VALUE_NEEDS_ACK");
  pending.delete(id); // single use
  return { total };
}
