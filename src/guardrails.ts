export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export interface Profile { diet: Diet; allergens: string[]; budget: number }
// Adapt the real dataset fields to this shape in the seed loader.
export interface Dish {
  id: string; restaurantId: string; name: string; price: number;
  kind: "veg" | "egg" | "nonveg"; jain: boolean;
  allergens: string[] | null; // null = unknown
}

const ALIAS: Record<string, string> = {
  peanuts: "peanut", groundnut: "peanut", groundnuts: "peanut",
  milk: "dairy", lactose: "dairy", eggs: "egg", nuts: "tree_nut",
  tree_nuts: "tree_nut", wheat: "gluten", soya: "soy",
};
export const norm = (a: string) => {
  const s = a.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ALIAS[s] ?? s;
};

export function violations(p: Profile, d: Dish): string[] {
  const out: string[] = [];
  if (p.diet === "veg" && d.kind !== "veg") out.push("diet: not vegetarian");
  if (p.diet === "jain" && !(d.jain && d.kind === "veg")) out.push("diet: not Jain");
  if (p.diet === "eggetarian" && d.kind === "nonveg") out.push("diet: contains meat");
  if (p.allergens.length) {
    if (d.allergens === null) out.push("allergen: information unknown");
    else {
      const has = new Set(d.allergens.map(norm));
      for (const a of p.allergens.map(norm))
        if (has.has(a)) out.push(`allergen: ${a}`);
    }
  }
  return out;
}
