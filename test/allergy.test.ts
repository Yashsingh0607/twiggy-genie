import { test } from "node:test";
import assert from "node:assert/strict";
import { saidAllergens } from "../src/agent.ts";

test("allergies typed in chat are detected", () => {
  assert.deepEqual(saidAllergens("spicy, no peanuts"), ["peanut"]);
  assert.deepEqual(saidAllergens("I am allergic to nuts"), ["peanut", "tree_nut"]);
  assert.deepEqual(saidAllergens("something with paneer"), []);
  assert.deepEqual(saidAllergens("allergic to peanuts, dairy and soy"), ["peanut", "dairy", "soy"]);
  assert.deepEqual(saidAllergens("gluten-free please"), ["gluten"]);
});
