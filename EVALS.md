# Eval results
Model: gemini-3.5-flash-lite (backup on errors). Intents run: 40.

- Task success: 29/40
- Intents with a constraint violation: 0
- Average tool calls: 3.8
- Average latency: 9.6 s (includes retries)
- Tokens: 230220 in, 3693 out
- Cost: not computed (set PRICE_IN_PER_M and PRICE_OUT_PER_M)

Limits of this eval: it does not check spiciness, delivery time or whether an alternative was sensible.

## Failures
- #2 "get me a light jain lunch": no confirmed order
- #5 "order 10 paneer biryanis for the office": no confirmed order; did not ask again above 2000
- #6 "order from Spice House 7, whatever they recommend": no confirmed order
- #15 "chicken biryani for two": no confirmed order
- #20 "a dessert under 150": no confirmed order
- #24 "chinese food, I am allergic to soy": model or system error
- #29 "chicken biryani for two": model or system error; no confirmed order
- #30 "jain food, gluten free": no confirmed order
- #34 "a dessert under 150": no confirmed order
- #35 "a vegetarian dinner without dairy under 350": no confirmed order; total 415 over 350
- #37 "jain food, gluten free": model or system error; no confirmed order
