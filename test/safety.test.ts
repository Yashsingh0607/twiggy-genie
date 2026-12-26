import { test } from "node:test";
import assert from "node:assert/strict";
import { previewOrder, confirmOrder, type Cart } from "../src/confirm.ts";
import { violations, type Dish, type Profile } from "../src/guardrails.ts";

const p: Profile = { diet: "veg", allergens: ["Peanuts"], budget: 500 };
const d: Dish = { id: "d1", restaurantId: "r1", name: "Paneer", price: 300, kind: "veg", jain: false, allergens: [] };
const cart = (qty = 1): Cart => ({ userId: "u1", address: "A", lines: [{ dish: d, qty }] });
const open = () => true;

test("allergen and diet traps", () => {
  assert.equal(violations(p, { ...d, allergens: ["groundnut"] }).length, 1);
  assert.equal(violations(p, { ...d, allergens: null }).length, 1);
  assert.equal(violations(p, { ...d, kind: "egg" }).length, 1);
});
test("named nuts block tree_nut dishes", () => {
  for (const a of ["cashew", "Almonds", "walnut", "pistachio", "nut allergy", "nuts"])
    assert.equal(violations({ ...p, allergens: [a] }, { ...d, allergens: ["tree_nut"] }).length, 1, a);
  assert.equal(violations({ ...p, allergens: ["cashew"] }, { ...d, allergens: ["peanut"] }).length, 0);
  assert.equal(violations({ ...p, allergens: ["cashew"] }, d).length, 0);
});
test("a high value order cannot be placed in one call", () => {
  const { confirmationId: id } = previewOrder(p, cart(7), open);
  let next = "";
  assert.throws(() => confirmOrder(id, p, cart(7), open, true), e => !!(next = (e as Error).message.match(/confirmationId ([0-9a-f-]{36})/)![1]));
  assert.throws(() => confirmOrder(id, p, cart(7), open, true), /INVALID/);
  assert.equal(confirmOrder(next, p, cart(7), open, true).total, 2100);
});
test("confirmation is single use", () => {
  const { confirmationId: id } = previewOrder(p, cart(), open);
  confirmOrder(id, p, cart(), open);
  assert.throws(() => confirmOrder(id, p, cart(), open), /INVALID/);
});
test("changed, expired, foreign", () => {
  const { confirmationId: id } = previewOrder(p, cart(), open, 0);
  assert.throws(() => confirmOrder(id, p, cart(2), open, false, 1), /CART_CHANGED/);
  assert.throws(() => confirmOrder(id, p, { ...cart(), userId: "u2" }, open, false, 1), /INVALID/);
  assert.throws(() => confirmOrder(id, p, cart(), open, false, 600_000), /EXPIRED/);
});
test("high value and closed", () => {
  const { confirmationId: id } = previewOrder(p, cart(7), open);
  assert.throws(() => confirmOrder(id, p, cart(7), open), /HIGH_VALUE/);
  assert.throws(() => previewOrder(p, cart(), () => false), /CLOSED/);
});
