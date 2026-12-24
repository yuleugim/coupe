// Recipes give the strength as a ratio or in Brix, the share of sugar by weight.
// Without one, equal parts is the usual syrup. Shared with the answers for agents.
export function sugarToWater(note: string | null | undefined, sugar = "sugar"): string {
  if (note && /\b66 brix|\b2:1/i.test(note)) return `2 parts ${sugar} to 1 part water`;
  if (note && /\b60 brix/i.test(note)) return `3 parts ${sugar} to 2 parts water`;
  return `equal parts ${sugar} and water`;
}

// Honey is already about one fifth water, so it needs less water for the same Brix.
export function honeyToWater(note: string | null | undefined): string {
  if (note && /\b66 brix/i.test(note)) return "4 parts honey to 1 part water";
  if (note && /\b63 brix|\b3:1/i.test(note)) return "3 parts honey to 1 part water";
  if (note && /\b2 1\/2:1/.test(note)) return "5 parts honey to 2 parts water";
  if (note && /\b2:1/.test(note)) return "2 parts honey to 1 part water";
  if (note && /\b50 brix/i.test(note)) return "3 parts honey to 2 parts water";
  return "equal parts honey and water";
}
