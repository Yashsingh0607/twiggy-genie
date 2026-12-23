import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { app } from "../src/server.ts";

test("order over real MCP", async () => {
  const srv = app.listen(0);
  const base = `http://localhost:${(srv.address() as any).port}`;
  const { token } = await (await fetch(base + "/api/eval/token", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["dairy"], city: "Delhi", budget: 1000 }) })).json() as any;
  const c = new Client({ name: "t", version: "1" });
  await c.connect(new StreamableHTTPClientTransport(new URL(base + "/mcp"), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  const call = (name: string, args = {}) => c.callTool({ name, arguments: args }) as Promise<any>;
  assert.equal((await c.listTools()).tools.length, 8);
  assert.ok((await call("add_to_cart", { dishId: "D0053", qty: 1 })).isError);
  await call("add_to_cart", { dishId: "D0051", qty: 2 });
  assert.ok((await call("place_order", { confirmationId: "fake" })).isError);
  const p = (await call("preview_order")).structuredContent;
  const o = (await call("place_order", { confirmationId: p.confirmationId })).structuredContent;
  assert.equal(o.total, 462);
  assert.equal((await call("track_order", { orderId: o.orderId })).structuredContent.status, "PLACED");
  await c.close(); srv.close();
});
