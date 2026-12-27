// Words that imply an allergen. A dish NAME match blocks even if the declared list misses it.
const WORDS: Record<string, RegExp> = {
  peanut: /\b(pea ?nuts?|ground ?nuts?|moong ?phali)\b/i,
  dairy: /\b(dairy|milk|lactose|paneer|butter|cheese|curd|cream|ghee|lassi|dahi|malai|kheer)\b/i,
  gluten: /\b(gluten|wheat|naan|roti|paratha|bread|maida)\b/i,
  egg: /\b(eggs?|omelette)\b/i,
  soy: /\b(soy|soya|tofu)\b/i,
  shellfish: /\b(shell ?fish|prawns?|shrimps?|crab|lobster)\b/i,
  tree_nut: /\b(tree[ _]?nuts?|cashews?|kaju|almonds?|badam|pista|walnuts?)\b/i,
};
export function canonicalAllergen(input: string) {
  const s = input.trim().replace(/[\s_-]+/g, " ");
  return Object.keys(WORDS).find(k => WORDS[k]!.test(s));
}
export function allergenHit(dish: { name: string; allergens: string[] }, user: string[]) {
  const declared = dish.allergens.map(a => canonicalAllergen(a) ?? a.trim().toLowerCase());
  return user.find(raw => {
    const a = canonicalAllergen(raw) ?? raw.trim().toLowerCase();
    return declared.includes(a) || WORDS[a]?.test(dish.name);
  });
}
// Restrictions the user states in chat. These only ever add to the profile.
export function statedAllergens(text: string) {
  const found = new Set<string>();
  const allergenTerm = /pea ?nuts?|ground ?nuts?|tree ?nuts?|\bnuts?\b|dairy|milk|lactose|gluten|eggs?\b|soya?\b|shell ?fish/gi;
  const addTerms = (part: string) => {
    for (const w of part.match(allergenTerm) ?? []) {
      if (/^nuts?$/i.test(w)) { found.add("peanut"); found.add("tree_nut"); }
      else { const c = canonicalAllergen(w); if (c) found.add(c); }
    }
  };
  for (const m of text.matchAll(/\b(?:no|without|avoid|skip|allergic to|allergy to)\b([^.!?]*)|([^.!?,]*)\ballerg(?:y|ies)\b/gi)) {
    addTerms(m[1] ?? m[2] ?? "");
  }
  for (const m of text.matchAll(/\b(pea ?nuts?|ground ?nuts?|tree ?nuts?|nuts?|dairy|milk|lactose|gluten|eggs?|soya?|shell ?fish)[\s-]+free\b/gi)) {
    addTerms(m[1] ?? "");
  }
  const hindi: [string, RegExp][] = [
    ["peanut", /pea ?nuts?|moong ?phali|मूंगफली|पीनट/i],
    ["dairy", /dairy|doodh|दूध|डेयरी/i],
    ["egg", /\banda\b|अंडा|अंडे/i],
    ["soy", /\bsoya?\b|सोया/i],
    ["gluten", /gluten|gehu|maida|गेहूं|मैदा|ग्लूटेन/i],
    ["shellfish", /jhinga|झींगा|shell ?fish/i],
    ["tree_nut", /kaju|badam|काजू|बादाम/i],
  ];
  for (const clause of text.split(/[.!?,।]/))
    if (/\b(mat|nahi|nahin|bina)\b|नहीं|मत|बिना/i.test(clause)) for (const [name, word] of hindi) if (word.test(clause)) found.add(name);
  return [...found];
}
