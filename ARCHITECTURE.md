# Architecture
    Browser -> Genie (agent.ts) -> MCP client -+
    Claude, Cursor, Inspector -----------------+-> /mcp (server.ts) -> rules -> store.ts -> Postgres
    REST /api/* -------------------------------'

One Node service. MCP and REST call the same operations, so their rules cannot drift. Genie uses the same MCP tools as any outside assistant.

## Why the confirmation id lives in code
A prompt can be ignored or injected. `confirm.ts` accepts an order only with an unexpired, single-use id bound to the user and the exact cart, prices and address. Rules are checked again at placement. Above Rs 2000 an explicit acknowledgement is required.

The id proves a preview happened, not that a person agreed. In Genie, the model is never given place_order: the server calls it only after the user's own "yes" (twice above Rs 2000). Outside MCP clients are responsible for asking their own user.

## Ask or act
Genie asks when the request cannot be acted on (such as "make it two" with an empty cart) or a named item is unavailable. For a food category it picks an option and shows a preview, since nothing is ordered without a yes.

## Guardrails
- Diet and allergens are checked at add, preview and placement. Unknown allergen data is blocked.
- Allergies typed in chat are added to the profile (common English phrasings only).
- Restaurant descriptions are never loaded, so injected text cannot reach the model.
- Every query for carts and orders is scoped to the token's user. Passwords use scrypt; tokens are stored hashed.

## One failure and the change
In the first run, "a vegetarian dinner without dairy under 350" reached a total of 415. The budget was only advice to the model. Now the agent rejects a preview above a limit stated in that message.
