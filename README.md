# Twiggy Genie
Food ordering for AI assistants: a commerce API, an MCP server and a web agent that share one set of rules.

**Live:** https://twiggy-genie-qazv.onrender.com (free hosting: the first request may be slow)

## Run locally
Node 22.9 or newer.

    npm install
    npm test
    npm start

`.env`: `DATABASE_URL` (Postgres; an embedded one is used if unset), `GEMINI_API_KEY`, optional `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL`.

## Test token
    curl -X POST https://twiggy-genie-qazv.onrender.com/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

## MCP
Streamable HTTP at `/mcp` with header `Authorization: Bearer <token>`. Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order. Checked with MCP Inspector.

## Features
Sign up and log in, diet and allergen profile, delivery ETA, order simulator, tool-call trace, live cart, live order tracking, voice input and spoken replies (browser support varies), Hinglish, "my usual", time-of-day and weather suggestions, streaming replies, group orders from a shared link.

## Evals
`npm run eval` runs all 40 sample intents against a temporary database and writes `EVALS.md` (success, violations, tool calls, latency, tokens).

- First full run: 29/40 (`EVALS-run1.md`).
- Later full run: 38/40. #4 did not ask a clarifying question; #16 failed on a model or system error, during Gemini quota and timeout warnings.

Between the runs:
- Agent: picks a dish and previews instead of stopping to ask; a stated "under N" blocks a costlier preview in code.
- Eval scoring: when the named dish, restaurant or dessert cannot be ordered safely in that city, the intent passes if nothing was ordered without a yes. This makes the two scores not directly comparable.

The eval does not check spiciness, delivery time or the quality of alternatives.

## Assumptions and limits
- ETA is prep time plus 3 minutes per km from the middle of the user's city.
- `is_open` decides whether a restaurant takes orders; `open_hours` is not used.
- Chat sessions and confirmation ids live in memory, so a restart means previewing again.
- Weather comes from Open-Meteo and is skipped if unavailable.
- Group links last 1 hour and reset on restart. Shared dishes must suit both the friend and the host.
- Gemini quotas can delay or fail chat replies. The MCP server does not use Gemini.
- Diet and allergy blocks cannot be overridden, including when ordering for someone else.
- Replies can be in Hindi, Marathi, Tamil, Telugu or Kannada. Allergies typed in chat are detected only in English phrasing.

## Setup file
Copy `.env.example` to `.env` and fill in the values.

## Test login
Web app: `demo@twiggy.test` / `demo-pass-1234` (Bengaluru). For the MCP server, create a token with `POST /api/eval/token`.

## Feature status
| Feature | Status |
|---|---|
| Sign up, log in, profile | Working |
| Commerce API, order simulator | Working; `open_hours` not used |
| 8 MCP tools at `/mcp` | Working |
| Agent with preview and confirmation | Working; depends on Gemini quota |
| Diet, allergen, high value guardrails | Enforced in code; allergies typed in chat: English only |
| Evals | 38/40 on the last full run, before later changes |
| Streaming, usual order, live tracking | Working |
| Voice | Browser dependent |
| Hinglish and Indian language replies | Model dependent, translations not reviewed |
| Group orders | Working; links last 1 hour, reset on restart |
| Time and weather suggestions | Working when the weather service responds |

## AI usage log
| Stage | What Claude did | What I did |
|---|---|---|
| Design and code | Wrote most of the server, agent, UI, tests and docs | Ran it locally and reported errors |
| Data | Adapted the loader to the dataset, found the `tree_nut` naming bug | Supplied the dataset |
| Debugging | Fixed cart, search, button and language bugs | Found them by testing in the browser |
| Evals | Wrote the script and fixes | Ran it with my Gemini key |
| Deployment | Gave instructions | Set up GitHub, Neon, Render and monitoring |
| Review | Checked findings from another AI reviewer against the code | Collected the review |

The app itself calls Google Gemini for chat.
