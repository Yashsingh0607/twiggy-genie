export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export interface Profile { diet: Diet; allergens: string[]; budget: number }
// Adapt the real dataset fields to this shape in the seed loader.
export interface Dish {
  id: string; restaurantId: string; name: string; price: number;
  kind: "veg" | "egg" | "nonveg"; jain: boolean;
  allergens: string[] | null; // null = unknown
}

const ALIAS: Record<string, string> = {
  cashew: "tree_nut", cashews: "tree_nut", almond: "tree_nut", almonds: "tree_nut", walnut: "tree_nut", walnuts: "tree_nut",
  pistachio: "tree_nut", pistachios: "tree_nut", hazelnut: "tree_nut", hazelnuts: "tree_nut",
  diary: "dairy", paneer: "dairy", cheese: "dairy", butter: "dairy", ghee: "dairy", curd: "dairy",
  prawn: "shellfish", prawns: "shellfish", shrimp: "shellfish", crab: "shellfish",
  peanuts: "peanut", groundnut: "peanut", groundnuts: "peanut",
  milk: "dairy", lactose: "dairy", eggs: "egg", nuts: "tree_nut",
  tree_nuts: "tree_nut", wheat: "gluten", soya: "soy",
};
// Other words people use for the dataset's allergen names.
const GROUPS: Record<string, string> = {
  tree_nut: "cashew kaju almond badam walnut akhrot pistachio pista hazelnut pecan treenut",
  dairy: "paneer cheese butter ghee curd cream yogurt yoghurt",
  shellfish: "prawn shrimp crab lobster", gluten: "maida", soy: "soybean tofu", peanut: "moongphali",
};
for (const [name, words] of Object.entries(GROUPS)) for (const w of words.split(" ")) ALIAS[w] = ALIAS[w + "s"] = name;

export const norm = (a: string) => {
  const s = a.trim().toLowerCase().replace(/[\s_-]*allerg(y|ies)$/, "").replace(/[\s-]+/g, "_");
  return ALIAS[s] ?? s;
};
// A plain "nut" allergy covers both kinds, to be safe.
export const expand = (a: string) => /^\s*nuts?(\s*allerg(y|ies))?\s*$/i.test(a) ? ["peanut", "tree_nut"] : [norm(a)];

// Allergens the dataset records. Anything else cannot be checked, so it is not treated as safe.
const TRACKED = new Set(["peanut", "tree_nut", "dairy", "gluten", "egg", "soy", "shellfish"]);
const NONE = new Set(["", "none", "nil", "no", "na", "n/a"]);

export function violations(p: Profile, d: Dish): string[] {
  const out: string[] = [];
  if (p.diet === "veg" && d.kind !== "veg") out.push("diet: not vegetarian");
  if (p.diet === "jain" && !(d.jain && d.kind === "veg")) out.push("diet: not Jain");
  if (p.diet === "eggetarian" && d.kind === "nonveg") out.push("diet: contains meat");
  if (p.allergens.length) {
    if (d.allergens === null) out.push("allergen: information unknown");
    else {
      const has = new Set(d.allergens.map(norm));
      for (const a of p.allergens.flatMap(expand))
        if (has.has(a)) out.push(`allergen: ${a}`);
    }
  }
  return out;
}
