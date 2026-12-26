// Group orders: friends add to the host's cart from a link. They cannot remove, preview or order.
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { app } from "./server.ts";
import * as s from "./store.ts";
import { violations, type Profile } from "./guardrails.ts";

const groups = new Map<string, { token: string; expires: number }>();
const Guest = z.object({ diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]), allergens: z.string().max(200).default("") });
const guestProfile = (g: z.infer<typeof Guest>): Profile => ({ diet: g.diet, allergens: g.allergens.split(",").filter(x => x.trim()), budget: 0 });

async function hostOf(code: string) {
  const g = groups.get(code);
  return g && g.expires > Date.now() ? s.userFor(g.token) : undefined;
}
// A dish must be safe for the friend AND the host, and from the cart's restaurant.
const allowed = (host: s.User, guest: Profile, d: s.FullDish) =>
  d.restaurantId === host.lines[0]?.dish.restaurantId && s.isOpen(d.restaurantId)
  && !violations(host.profile, d).length && !violations(guest, d).length;

app.post("/api/group", async (req, res) => {
  const token = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
  if (!(await s.userFor(token))) return void res.status(401).end();
  const code = randomBytes(16).toString("hex");
  groups.set(code, { token, expires: Date.now() + 3_600_000 });
  res.json({ code });
});
app.get("/api/group/:code", async (req, res) => {
  const host = await hostOf(req.params.code), g = Guest.safeParse(req.query);
  if (!host) return void res.status(404).json({ error: "LINK_EXPIRED" });
  if (!g.success) return void res.status(400).json({ error: "BAD_REQUEST" });
  const rid = host.lines[0]?.dish.restaurantId;
  res.json({
    restaurant: rid ? s.rest(rid)?.name : null,
    cart: host.lines.map(l => ({ name: l.dish.name, qty: l.qty })),
    dishes: s.dishes.filter(d => allowed(host, guestProfile(g.data), d)).map(d => ({ dishId: d.id, name: d.name, price: d.price })),
  });
});
app.post("/api/group/:code/add", async (req, res) => {
  const host = await hostOf(req.params.code), g = Guest.safeParse(req.body);
  if (!host) return void res.status(404).json({ error: "LINK_EXPIRED" });
  const dish = s.dishes.find(d => d.id === req.body.dishId);
  if (!g.success || !dish || !allowed(host, guestProfile(g.data), dish)) return void res.status(400).json({ error: "DISH_NOT_ALLOWED" });
  const line = host.lines.find(l => l.dish.id === dish.id);
  if (line && line.qty >= 50) return void res.status(400).json({ error: "TOO_MANY" });
  if (line) line.qty++; else host.lines.push({ dish, qty: 1 });
  await s.saveCart(host);
  res.json({ ok: true });
});
