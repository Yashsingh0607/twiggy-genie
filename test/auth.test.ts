import { test } from "node:test";
import assert from "node:assert/strict";
import { app } from "../src/server.ts";

test("signup, login, per-user REST", async () => {
  const srv = app.listen(0);
  const base = `http://localhost:${(srv.address() as any).port}`;
  const post = (p: string, body: object) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const acc = { email: "a@b.com", password: "password123", diet: "veg", allergens: [], city: "Pune", budget: 500 };
  assert.equal((await post("/api/auth/signup", acc)).status, 200);
  assert.equal((await post("/api/auth/signup", acc)).status, 400);
  assert.equal((await post("/api/auth/login", { ...acc, password: "wrongpass" })).status, 401);
  const { token } = await (await post("/api/auth/login", acc)).json() as any;
  const r = await fetch(base + "/api/restaurants?maxPrice=300", { headers: { authorization: `Bearer ${token}` } });
  assert.ok((await r.json() as any).restaurants.length);
  assert.equal((await fetch(base + "/api/cart")).status, 401);
  srv.close();
});
