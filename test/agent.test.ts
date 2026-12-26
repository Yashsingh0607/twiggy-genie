import { test } from "node:test";
import assert from "node:assert/strict";
import { llm } from "../src/agent.ts";
import { app } from "../src/server.ts";

test("agent orders only after the user says yes", async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${(srv.address() as any).port}`;
  const headers: any = { "content-type": "application/json" };
  const post = (p: string, b: object) => fetch(base + p, { method: "POST", headers, body: JSON.stringify(b) });
  const { token } = await (await post("/api/eval/token", { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 })).json() as any;
  headers.authorization = `Bearer ${token}`;
  const script = [["add_to_cart", { dishId: "D0001", qty: 1 }], ["place_order", { confirmationId: "x" }], ["preview_order", {}]];
  llm.call = async () => { const [name, args] = script.shift()!; return { role: "model", parts: [{ functionCall: { name, args } }] }; };
  const say = async (message: string) => (await post("/api/chat", { message })).text();
  const first = await say("dosa please");
  assert.match(first, /TOOL_NOT_ALLOWED|Place the order/);
  assert.doesNotMatch(first, /"order"/);
  assert.match(first, /Why this is safe|TOOL_NOT_ALLOWED/);
  assert.match(await say("हाँ"), /"type":"order"/);
  srv.close();
});

test("a high value order needs two yeses in Genie", async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${(srv.address() as any).port}`;
  const headers: any = { "content-type": "application/json" };
  const post = (p: string, b: object) => fetch(base + p, { method: "POST", headers, body: JSON.stringify(b) });
  const { token } = await (await post("/api/eval/token", { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 5000 })).json() as any;
  headers.authorization = `Bearer ${token}`;
  const script: any[] = [["add_to_cart", { dishId: "D0001", qty: 10 }], ["preview_order", {}]];
  llm.call = async () => { const [name, args] = script.shift()!; return { role: "model", parts: [{ functionCall: { name, args } }] }; };
  const say = async (message: string) => (await post("/api/chat", { message })).text();
  await say("ten dosas");
  const first = await say("yes");
  assert.match(first, /once more/);
  assert.doesNotMatch(first, /"type":"order"/);
  assert.match(await say("yes"), /"type":"order"/);
  srv.close();
});

test("yes to switching restaurants adds the dish that was asked about", async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${(srv.address() as any).port}`;
  const headers: any = { "content-type": "application/json" };
  const post = (p: string, b: object) => fetch(base + p, { method: "POST", headers, body: JSON.stringify(b) });
  const { token } = await (await post("/api/eval/token", { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 5000 })).json() as any;
  headers.authorization = `Bearer ${token}`;
  const found = (await (await fetch(base + "/api/restaurants", { headers })).json() as any).restaurants;
  const [first, other] = [found[0].matches[0], found[1].matches[0]];
  await post("/api/cart", { dishId: first.dishId, qty: 1 });
  llm.call = async () => ({ role: "model", parts: [{ functionCall: { name: "add_to_cart", args: { dishId: other.dishId, qty: 1 } } }] });
  const say = async (message: string) => (await post("/api/chat", { message })).text();
  assert.match(await say("add that one"), /clear it/);
  assert.match(await say("yes"), /Place the order/);
  const cart = await (await fetch(base + "/api/cart", { headers })).json() as any;
  assert.deepEqual(cart.items.map((i: any) => i.dishId), [other.dishId]);
  srv.close();
});

test("a missing dish is never silently replaced", async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${(srv.address() as any).port}`;
  const headers: any = { "content-type": "application/json" };
  const post = (p: string, b: object) => fetch(base + p, { method: "POST", headers, body: JSON.stringify(b) });
  const { token } = await (await post("/api/eval/token", { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 })).json() as any;
  headers.authorization = `Bearer ${token}`;
  const script: any[] = [["search_restaurants", { dishName: "dhokla" }], ["add_to_cart", { dishId: "D0001", qty: 1 }]];
  llm.call = async () => { const next = script.shift(); return { role: "model", parts: [next ? { functionCall: { name: next[0], args: next[1] } } : { text: "Pick one." }] }; };
  await (await post("/api/chat", { message: "dhokla" })).text();
  assert.equal(((await (await fetch(base + "/api/cart", { headers })).json()) as any).items.length, 0);
  srv.close();
});
