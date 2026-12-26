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
  assert.match(await say("yes"), /"type":"order"/);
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
