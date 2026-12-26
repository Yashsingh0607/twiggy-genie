import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { q } from "./db.ts";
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
export function centre(city: string) {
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
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const derive = (pw: string, salt: string) => scryptSync(pw, salt, 32);

async function issue(userId: string) {
  const token = randomBytes(32).toString("hex");
  await q("insert into tokens values ($1,$2)", [sha(token), userId]);
  return token;
}
export async function createUser(profile: Profile, address: string, login?: { email: string; password: string }) {
  const id = randomUUID(), salt = randomBytes(16).toString("hex");
  const rows = await q("insert into users (id,email,pass,profile,address) values ($1,$2,$3,$4,$5) on conflict (email) do nothing returning id",
    [id, login?.email.toLowerCase() ?? null, login ? `${salt}:${derive(login.password, salt).toString("hex")}` : null, JSON.stringify(profile), address]);
  if (!rows.length) throw new Error("EMAIL_TAKEN");
  return issue(id);
}
export async function login(email: string, password: string) {
  const [u] = await q("select id, pass from users where email=$1", [email.toLowerCase()]);
  const [salt, hash] = u?.pass?.split(":") ?? [];
  if (!hash || !timingSafeEqual(derive(password, salt), Buffer.from(hash, "hex"))) throw new Error("BAD_LOGIN");
  return issue(u.id);
}
export async function userFor(token: string): Promise<User | undefined> {
  const [u] = await q("select u.* from users u join tokens t on t.user_id=u.id where t.hash=$1", [sha(token)]);
  if (!u) return;
  const lines = u.cart.flatMap((c: any) => {
    const dish = dishes.find(d => d.id === c.dishId);
    return dish ? [{ dish, qty: c.qty }] : [];
  });
  return { id: u.id, profile: u.profile, address: u.address, lines };
}
export const saveProfile = (id: string, profile: Profile, address: string) =>
  q("update users set profile=$2, address=$3 where id=$1", [id, JSON.stringify(profile), address]);
export const saveCart = (u: User) =>
  q("update users set cart=$2 where id=$1", [u.id, JSON.stringify(u.lines.map(l => ({ dishId: l.dish.id, qty: l.qty })))]);
export const cartOf = (u: User): Cart => ({ userId: u.id, address: u.address, lines: u.lines });

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STEP_MS = 30_000; // simulator speed
export async function createOrder(u: User, total: number) {
  const id = randomUUID();
  await q("insert into orders (id,user_id,items,total,created) values ($1,$2,$3,$4,$5)",
    [id, u.id, JSON.stringify(u.lines.map(l => ({ dishId: l.dish.id, qty: l.qty }))), total, Date.now()]);
  return id;
}
export async function status(userId: string, id: string) {
  const [o] = await q("select * from orders where id=$1 and user_id=$2", [id, userId]);
  if (!o) throw new Error("ORDER_NOT_FOUND");
  return o.cancelled ? "CANCELLED" : STEPS[Math.min(4, Math.floor((Date.now() - Number(o.created)) / STEP_MS))];
}
export async function cancel(userId: string, id: string) {
  if (!["PLACED", "ACCEPTED"].includes(await status(userId, id))) throw new Error("CANNOT_CANCEL");
  await q("update orders set cancelled=true where id=$1 and user_id=$2", [id, userId]);
}
