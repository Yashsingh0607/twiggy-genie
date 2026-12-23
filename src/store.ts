import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Cart, Line } from "./confirm.ts";
import type { Dish, Profile } from "./guardrails.ts";

export interface Restaurant { id: string; name: string; city: string; cuisine: string; rating: number; open: boolean; lat: number; lng: number }
export type FullDish = Dish & { spice: number; prepMin: number; rating: number };
const load = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
// Descriptions are deliberately not loaded: they contain prompt injections.
export const restaurants: Restaurant[] = load("restaurants").map((r: any) => ({
  id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, rating: r.rating, open: r.is_open === true, lat: r.lat, lng: r.lng,
}));
export const dishes: FullDish[] = load("dishes").map((d: any) => ({
  id: d.id, restaurantId: d.restaurant_id, name: d.name, price: d.price, kind: d.veg_type, jain: d.jain_friendly === true,
  allergens: Array.isArray(d.allergens) ? d.allergens : null, spice: d.spice_level, prepMin: d.prep_minutes, rating: d.rating,
}));
const byId = new Map(restaurants.map(r => [r.id, r]));
export const rest = (id: string) => byId.get(id);
export const isOpen = (id: string) => byId.get(id)?.open === true;
export const sameCity = (r: Restaurant, city: string) => r.city.toLowerCase() === city.trim().toLowerCase();

// Until the user gives coordinates, assume the middle of their city.
function centre(city: string) {
  const l = restaurants.filter(r => sameCity(r, city));
  if (!l.length) return undefined;
  return { lat: l.reduce((t, r) => t + r.lat, 0) / l.length, lng: l.reduce((t, r) => t + r.lng, 0) / l.length };
}
export function eta(r: Restaurant, city: string, prepMin: number) {
  const c = centre(city);
  if (!c) return Infinity;
  const km = 111 * Math.hypot(r.lat - c.lat, (r.lng - c.lng) * Math.cos(c.lat * Math.PI / 180));
  return prepMin + Math.ceil(km * 3); // assumes 20 km/h
}

export interface User { id: string; profile: Profile; address: string; lines: Line[] }
const tokens = new Map<string, User>();
export function createUser(profile: Profile, address: string) {
  const token = randomUUID();
  tokens.set(token, { id: randomUUID(), profile, address, lines: [] });
  return token;
}
export const userFor = (token: string) => tokens.get(token);
export const cartOf = (u: User): Cart => ({ userId: u.id, address: u.address, lines: u.lines });

interface Order { id: string; userId: string; total: number; at: number; cancelled: boolean }
const orders = new Map<string, Order>();
const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STEP_MS = 30_000; // simulator speed
export function createOrder(userId: string, total: number) {
  const o = { id: randomUUID(), userId, total, at: Date.now(), cancelled: false };
  orders.set(o.id, o);
  return o.id;
}
function own(userId: string, id: string) {
  const o = orders.get(id);
  if (!o || o.userId !== userId) throw new Error("ORDER_NOT_FOUND");
  return o;
}
export function status(userId: string, id: string) {
  const o = own(userId, id);
  return o.cancelled ? "CANCELLED" : STEPS[Math.min(4, Math.floor((Date.now() - o.at) / STEP_MS))];
}
export function cancel(userId: string, id: string) {
  if (!["PLACED", "ACCEPTED"].includes(status(userId, id))) throw new Error("CANNOT_CANCEL");
  own(userId, id).cancelled = true;
}
