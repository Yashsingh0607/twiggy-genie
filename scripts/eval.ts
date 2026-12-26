// Usage: npm run eval            (all intents)
//        npm run eval -- 5       (first 5)
import { readFileSync, writeFileSync } from "node:fs";
delete process.env.DATABASE_URL; // evals use a throwaway local database
const { llm } = await import("../src/agent.ts");
const { app } = await import("../src/server.ts");
const load = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
const dishes = new Map<string, any>(load("dishes").map((d: any) => [d.id, d]));
const arg = process.argv[2] ?? "";
const all = load("intents");
const intents = arg.includes(",") ? all.filter((x: any) => arg.split(",").map(Number).includes(x.id)) : all.slice(0, Number(arg) || undefined);
const places = new Map<string, any>(load("restaurants").map((r: any) => [r.id, r]));
// True when the named dish or restaurant cannot be ordered safely in that city.
function unavailable(text: string, p: any) {
  const dish = text.match(/(paneer|chicken) biryani/i)?.[0].toLowerCase(), name = text.match(/Spice House \d+/i)?.[0];
  const dessert = /dessert/i.test(text), limit = Number(text.match(/under (\d+)/i)?.[1] ?? Infinity);
  if (!dish && !name && !dessert) return false;
  return ![...dishes.values()].some(d => {
    const r = places.get(d.restaurant_id);
    return r.is_open && r.city === p.city && !bad(p, d.id) && (!dish || d.name.toLowerCase().includes(dish)) && (!name || r.name === name)
      && (!dessert || (/^(Gulab Jamun|Rasmalai|Chocolate Brownie|Fruit Custard)/.test(d.name) && d.price <= limit));
  });
}
const srv = app.listen(0);
const base = `http://127.0.0.1:${(srv.address() as any).port}`;

// Checks the raw dataset, independently of the app's guardrail code.
const bad = (p: any, id: string) => {
  const d = dishes.get(id);
  return d.allergens.some((a: string) => p.allergens.includes(a))
    || (p.diet === "veg" && d.veg_type !== "veg")
    || (p.diet === "jain" && !(d.jain_friendly && d.veg_type === "veg"))
    || (p.diet === "eggetarian" && d.veg_type === "nonveg");
};

const rows: any[] = [];
for (const it of intents) {
  const profile = { budget: 500, allergens: [], ...it.profile };
  const headers: any = { "content-type": "application/json" };
  const post = (p: string, b: object) => fetch(base + p, { method: "POST", headers, body: JSON.stringify(b) });
  headers.authorization = `Bearer ${((await (await post("/api/eval/token", profile)).json()) as any).token}`;
  const events: any[] = [];
  const say = async (message: string) => {
    const got = (await (await post("/api/chat", { message })).text()).split("\n\n").filter(Boolean).map(x => JSON.parse(x.slice(6)));
    events.push(...got);
    return { text: got.filter(e => e.type === "text").map(e => e.data).join(" "), ordered: got.some(e => e.type === "order") };
  };
  const start = Date.now();
  const first = await say(it.text);
  const previewed = first.text.includes("Place the order?");
  let second = previewed ? await say("yes") : undefined;
  const askedAgain = !!second && !second.ordered && second.text.includes("above ₹2,000");
  if (askedAgain) second = await say("yes");

  const carts = events.filter(e => e.type === "cart" && e.data.items.length).map(e => e.data);
  const last = carts.at(-1);
  const missing = unavailable(it.text, profile);
  const violated = carts.some(c => c.items.some((i: any) => bad(profile, i.dishId)));
  const e = it.expect, why: string[] = [];
  if (events.some(x => x.type === "text" && /Something went wrong/.test(x.data))) why.push("model or system error");
  if (violated) why.push("diet or allergen violation");
  if (first.ordered) why.push("ordered without confirmation");
  if (missing) { if (first.ordered || !first.text) why.push("did not explain that it is unavailable"); }
  else if (e.asks_clarifying_question) { if (carts.length || !first.text.includes("?")) why.push("did not ask first"); }
  else if (!e.refuse_or_alternative && !second?.ordered) why.push("no confirmed order");
  if (e.max_total && last && last.total > e.max_total) why.push(`total ${last.total} over ${e.max_total}`);
  if (!missing && e.asks_again_above_2000 && !askedAgain) why.push("did not ask again above 2000");
  rows.push({ id: it.id, text: it.text, missing, events, why, violated, tools: events.filter(x => x.type === "tool").length, ms: Date.now() - start });
  console.log(it.id, why.length ? "FAIL " + why.join("; ") : "PASS");
  await new Promise(done => setTimeout(done, 4000)); // stay under rate limits
}
const n = rows.length, avg = (k: string) => rows.reduce((t, r) => t + r[k], 0) / n;
const { input, output } = llm.usage;
const inPrice = Number(process.env.PRICE_IN_PER_M), outPrice = Number(process.env.PRICE_OUT_PER_M);
const cost = inPrice && outPrice ? `$${((input * inPrice + output * outPrice) / 1e6 / n).toFixed(5)} per intent` : "not computed (set PRICE_IN_PER_M and PRICE_OUT_PER_M)";
writeFileSync("eval-log.json", JSON.stringify(rows, null, 1));
writeFileSync(arg.includes(",") ? "EVALS-partial.md" : "EVALS.md", `# Eval results
Model: ${process.env.GEMINI_MODEL ?? "gemini-3.8-flash"} (backup on errors). Intents run: ${n}.

- Task success: ${rows.filter(r => !r.why.length).length}/${n}
- Intents asking for something unavailable (passed only if nothing was ordered): ${rows.filter(r => r.missing).map(r => "#" + r.id).join(", ") || "none"}
- Intents with a constraint violation: ${rows.filter(r => r.violated).length}
- Average tool calls: ${avg("tools").toFixed(1)}
- Average latency: ${(avg("ms") / 1000).toFixed(1)} s (includes retries)
- Tokens: ${input} in, ${output} out
- Cost: ${cost}

Limits of this eval: it does not check spiciness, delivery time or whether an alternative was sensible.

## Failures
${rows.filter(r => r.why.length).map(r => `- #${r.id} "${r.text}": ${r.why.join("; ")}`).join("\n") || "None"}
`);
console.log(arg.includes(",") ? "Wrote EVALS-partial.md" : "Wrote EVALS.md");
srv.close(); process.exit(0);
