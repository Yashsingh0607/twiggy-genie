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

## Diagram

```mermaid
flowchart LR
  B[Browser] --> G[Genie agent]
  G -->|MCP client| M[/mcp/]
  X[Claude, Cursor, Inspector] --> M
  R[REST /api] --> O[Shared operations]
  M --> O
  O --> C[Guardrails and confirmation]
  O --> D[(Postgres)]
  O --> J[Menu JSON, no descriptions]
  G --> L[Gemini]
```

## Data model
| Table | Columns |
|---|---|
| users | id, email (unique), pass (salted scrypt), profile (diet, allergens, budget), address (city), cart (dish ids and quantities) |
| tokens | hash (SHA-256 of the token), user_id |
| orders | id, user_id, items, total, created, cancelled |

Restaurants and dishes are read-only, loaded from `data/`. Order status is derived from the creation time. Confirmations, chat sessions and group links are held in memory.

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| One service for API, MCP and web | Shared rules, one deployment | Parts cannot scale separately |
| Cart stored as JSON on the user | Simple | Concurrent edits can overwrite each other |
| Confirmations in memory | Simple single use | Lost on restart; one instance only |
| Menu loaded into memory from JSON | Fast, descriptions never loaded | Menu changes need a redeploy |
| Status derived from time | No background worker | Simulation only |
| Profile budget flagged, not blocked | High value orders can still be confirmed | Users can exceed their default |
