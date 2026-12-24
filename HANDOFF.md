# Twiggy Genie handoff (paste into a new chat with the brief and this code zip)

## Decisions (proposed)
TypeScript, Express, official MCP SDK (Streamable HTTP), Postgres (Neon), React (Vite), Gemini or Groq tool calling. One deployable service.

## Done
- src/guardrails.ts: diet and allergen rules (unknown allergen data is blocked)
- src/confirm.ts: preview/confirm, bound to user and cart, 10 min TTL, single use, above Rs 2000 needs ack
- test/safety.test.ts

## Assumptions to verify against the dataset README
Dish fields (veg/egg/nonveg, jain, allergens), restaurant opening hours, the 40 intents format.

- src/server.ts, src/store.ts: MCP /mcp with 8 tools, eval token; real dataset in data/, users, carts and orders in Postgres (PGlite without DATABASE_URL); confirmations in memory; ETA 3 min per km from city centre; is_open used, open_hours ignored (deadline Sun 27 Dec 11:59 PM)

## Next, in order
- DONE: db.ts, signup/login, profile, REST API (test/auth.test.ts)
3. MCP: verify in MCP Inspector, deploy
- DONE: agent.ts (Gemini, code-enforced yes, tracking SSE), public/index.html (chat, tool trace, cart, voice). TODO: token streaming, "your usual", group orders, time/weather suggestions
5. Evals (25+ intents), deploy, README, ARCHITECTURE.md
6. Bonus: Hinglish, voice, live tracking

## Rules to keep
- Check violations() in add_to_cart as well as preview and place.
- Never send restaurant descriptions to the LLM; return structured fields only. Treat names as data.
- Genie calls place_order only after the user's own "yes" (enforce in server code, not the prompt); set the high-value ack only after a second yes.
- Persist confirmations in the DB and consume them in one atomic statement with order creation.
