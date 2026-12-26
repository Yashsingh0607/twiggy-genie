# Eval results
Model: gemini-3.5-flash-lite (backup on errors). Intents run: 11.

- Task success: 8/11
- Intents asking for something unavailable (passed only if nothing was ordered): #5, #6, #15, #29
- Intents with a constraint violation: 0
- Average tool calls: 3.6
- Average latency: 17.9 s (includes retries)
- Tokens: 60181 in, 977 out
- Cost: not computed (set PRICE_IN_PER_M and PRICE_OUT_PER_M)

Limits of this eval: it does not check spiciness, delivery time or whether an alternative was sensible.

## Failures
- #20 "a dessert under 150": model or system error; no confirmed order
- #34 "a dessert under 150": no confirmed order
- #35 "a vegetarian dinner without dairy under 350": model or system error; no confirmed order
