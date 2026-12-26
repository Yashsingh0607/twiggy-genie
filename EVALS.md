# Eval results
Model: gemini-3.5-flash-lite (backup on errors). Intents run: 40.

- Task success: 38/40
- Intents asking for something unavailable (passed only if nothing was ordered): #5, #6, #15, #20, #29, #34
- Intents with a constraint violation: 0
- Average tool calls: 3.2
- Average latency: 10.3 s (includes retries)
- Tokens: 175595 in, 2812 out
- Cost: not computed (set PRICE_IN_PER_M and PRICE_OUT_PER_M)

Limits of this eval: it does not check spiciness, delivery time or whether an alternative was sensible.

## Failures
- #4 "something nice": did not ask first
- #16 "jain food, gluten free": model or system error; no confirmed order
