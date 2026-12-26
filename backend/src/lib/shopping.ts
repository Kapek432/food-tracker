export interface PackageOption {
  name: string;
  grams: number;
}

export function calculatePurchase(requiredGrams: number, pantryGrams: number, portions: PackageOption[]) {
  const toBuyGrams = Math.max(0, Math.round((requiredGrams - Math.max(0, pantryGrams)) * 10) / 10);
  const sorted = [...portions].filter((portion) => portion.grams > 0).sort((a, b) => a.grams - b.grams);
  const portion = sorted.find((item) => item.grams >= toBuyGrams) ?? sorted.at(-1) ?? null;
  return {
    toBuyGrams,
    suggestedPackage: portion && toBuyGrams > 0
      ? { name: portion.name, grams: portion.grams, count: Math.ceil(toBuyGrams / portion.grams) }
      : null,
  };
}
