import express from "express";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as s from "./store.ts";
import { previewOrder, confirmOrder } from "./confirm.ts";
import { violations } from "./guardrails.ts";

const view = (u: s.User) => ({
  items: u.lines.map(l => ({ dishId: l.dish.id, name: l.dish.name, qty: l.qty, price: l.dish.price })),
  total: u.lines.reduce((t, l) => t + l.qty * l.dish.price, 0),
});
const item = z.object({ dishId: z.string(), name: z.string(), qty: z.number(), price: z.number() });
const cartShape = { items: z.array(item), total: z.number() };
const dishOut = z.object({ dishId: z.string(), name: z.string(), price: z.number(), spice: z.number(), prepMin: z.number() });
const out = (d: s.FullDish) => ({ dishId: d.id, name: d.name, price: d.price, spice: d.spice, prepMin: d.prepMin });

function build(u: s.User) {
  const m = new McpServer({ name: "twiggy", version: "0.1.0" });
  const tool = (name: string, description: string, inputSchema: any, outputSchema: any, fn: (a: any) => object) =>
    m.registerTool(name, { description, inputSchema, outputSchema }, async (a: any) => {
      try {
        const out: any = fn(a);
        return { content: [{ type: "text" as const, text: JSON.stringify(out) }], structuredContent: out };
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    });
  const safeMenu = (rid: string) => s.dishes.filter(d => d.restaurantId === rid && !violations(u.profile, d).length);

  tool("search_restaurants", "Open restaurants in the user's city with matching dishes safe for this user",
    { cuisine: z.string().optional(), dishName: z.string().optional(), vegOnly: z.boolean().optional(), minSpice: z.number().optional(),
      maxPrice: z.number().optional(), minRating: z.number().optional(), maxEtaMin: z.number().optional() },
    { restaurants: z.array(z.object({ restaurantId: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(), etaMin: z.number(), matches: z.array(dishOut) })) },
    a => ({ restaurants: s.restaurants
      .filter(r => r.open && s.sameCity(r, u.address) && r.rating >= (a.minRating ?? 0)
        && (!a.cuisine || r.cuisine.toLowerCase() === a.cuisine.toLowerCase()))
      .flatMap(r => {
        const m = safeMenu(r.id).filter(d => d.price <= (a.maxPrice ?? Infinity) && d.spice >= (a.minSpice ?? 0)
          && (!a.vegOnly || d.kind === "veg") && (!a.dishName || d.name.toLowerCase().includes(a.dishName.toLowerCase()))
          && s.eta(r, u.address, d.prepMin) <= (a.maxEtaMin ?? Infinity));
        return m.length ? [{ restaurantId: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating,
          etaMin: s.eta(r, u.address, Math.min(...m.map(d => d.prepMin))), matches: m.slice(0, 3).map(out) }] : [];
      })
      .sort((x, y) => y.rating - x.rating).slice(0, 10) }));
  tool("get_menu", "Menu filtered to the user's diet and allergens", { restaurantId: z.string() },
    { dishes: z.array(dishOut) },
    a => {
      if (!s.rest(a.restaurantId)) throw new Error("RESTAURANT_NOT_FOUND");
      return { dishes: safeMenu(a.restaurantId).map(out) };
    });
  tool("add_to_cart", "Set the quantity of a dish; 0 removes it", { dishId: z.string(), qty: z.number().int().min(0).max(50) }, cartShape, a => {
    const dish = s.dishes.find(d => d.id === a.dishId);
    if (!dish) throw new Error("DISH_NOT_FOUND");
    if (a.qty > 0) {
      const v = violations(u.profile, dish);
      if (v.length) throw new Error("BLOCKED: " + v.join(", "));
      if (!s.sameCity(s.rest(dish.restaurantId)!, u.address)) throw new Error("NOT_DELIVERABLE: other city");
      if (!s.isOpen(dish.restaurantId)) throw new Error("RESTAURANT_CLOSED");
      if (u.lines.some(l => l.dish.restaurantId !== dish.restaurantId)) throw new Error("MULTIPLE_RESTAURANTS: empty the cart first");
    }
    u.lines = u.lines.filter(l => l.dish.id !== dish.id);
    if (a.qty > 0) u.lines.push({ dish, qty: a.qty });
    return view(u);
  });
  tool("view_cart", "Show the cart", {}, cartShape, () => view(u));
  tool("preview_order", "Show this to the user and get a yes before place_order", {},
    { ...cartShape, confirmationId: z.string(), overBudget: z.boolean(), highValue: z.boolean() },
    () => ({ ...view(u), ...previewOrder(u.profile, s.cartOf(u), s.isOpen) }));
  tool("place_order", "Only after the user says yes. Above Rs 2000, ask a second time, then set acknowledgeHighValue",
    { confirmationId: z.string(), acknowledgeHighValue: z.boolean().optional() },
    { orderId: z.string(), total: z.number() },
    a => {
      const { total } = confirmOrder(a.confirmationId, u.profile, s.cartOf(u), s.isOpen, a.acknowledgeHighValue);
      const orderId = s.createOrder(u.id, total);
      u.lines = [];
      return { orderId, total };
    });
  tool("track_order", "Order status", { orderId: z.string() }, { status: z.string() }, a => ({ status: s.status(u.id, a.orderId) }));
  tool("cancel_order", "Cancel before preparation starts", { orderId: z.string() }, { status: z.string() },
    a => { s.cancel(u.id, a.orderId); return { status: "CANCELLED" }; });
  return m;
}

export const app = express();
app.use(express.json());
const Profile = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]), allergens: z.array(z.string()),
  city: z.string(), budget: z.number().positive(),
});
app.post("/api/eval/token", (req, res) => {
  const p = Profile.safeParse(req.body);
  if (!p.success) return void res.status(400).json({ error: p.error.issues });
  const { city, ...profile } = p.data;
  res.json({ token: s.createUser(profile, city) });
});
app.all("/mcp", async (req, res) => {
  const u = s.userFor(req.headers.authorization?.replace(/^Bearer /, "") ?? "");
  if (!u) return void res.status(401).json({ error: "invalid token" });
  if (req.method !== "POST") return void res.status(405).end();
  const server = build(u);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
