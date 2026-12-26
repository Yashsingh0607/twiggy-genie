import { test } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/server.ts";
import "../src/group.ts";
import { dishes, restaurants } from "../src/store.ts";

test("group limits, user isolation, bad input, no descriptions", async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${(srv.address() as any).port}`;
  const call = async (path: string, body?: object, token?: string) => {
    const r = await fetch(base + path, { method: body ? "POST" : "GET", body: body && JSON.stringify(body),
      headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) } });
    return { status: r.status, body: await r.json().catch(() => ({})) as any };
  };
  const make = async () => (await call("/api/eval/token", { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 })).body.token;
  const [a, b] = [await make(), await make()];
  assert.equal((await call("/api/eval/token", { diet: "keto" })).status, 400);

  const open = restaurants.find(r => r.open && r.city === "Bengaluru")!;
  const menu = dishes.filter(d => d.restaurantId === open.id);
  await call("/api/cart", { dishId: menu[0].id, qty: 1 }, a);
  const { code } = (await call("/api/group", {}, a)).body;
  const meat = menu.find(d => d.kind === "nonveg") ?? dishes.find(d => d.kind === "nonveg")!;
  assert.equal((await call(`/api/group/${code}/add`, { diet: "veg", dishId: meat.id })).status, 400);
  assert.equal((await call("/api/group/wrong?diet=veg")).status, 404);

  const shown = (await call("/api/restaurants", undefined, a)).body;
  assert.ok(!JSON.stringify(shown).includes("description"));

  const p = (await call("/api/orders/preview", {}, a)).body;
  assert.equal((await call("/api/orders", { confirmationId: p.confirmationId }, b)).status, 400);
  const o = (await call("/api/orders", { confirmationId: p.confirmationId }, a)).body;
  assert.equal((await call(`/api/orders/${o.orderId}`, undefined, b)).status, 400);
  assert.equal((await call(`/api/orders/${o.orderId}/cancel`, {}, b)).status, 400);
  srv.close();
});
