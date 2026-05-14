interface MatchableProduct {
  id: number;
  name: string;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): Set<string> {
  return new Set(normalize(s).split(" ").filter((t) => t.length >= 2));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersect = 0;
  for (const x of a) if (b.has(x)) intersect++;
  return intersect / (a.size + b.size - intersect);
}

export interface MatchResult<P extends MatchableProduct> {
  product: P | null;
  score: number;
}

export function fuzzyMatchProduct<P extends MatchableProduct>(
  recognizedName: string,
  products: P[],
): MatchResult<P> {
  if (!recognizedName || products.length === 0) return { product: null, score: 0 };
  const targetNorm = normalize(recognizedName);
  const targetTokens = tokens(recognizedName);
  if (!targetNorm) return { product: null, score: 0 };

  let best: P | null = null;
  let bestScore = 0;

  for (const p of products) {
    const pNorm = normalize(p.name);
    if (!pNorm) continue;
    let score = 0;
    if (pNorm === targetNorm) score = 1.0;
    else if (pNorm.includes(targetNorm) || targetNorm.includes(pNorm)) {
      const ratio = Math.min(pNorm.length, targetNorm.length) / Math.max(pNorm.length, targetNorm.length);
      score = 0.6 + 0.3 * ratio;
    } else {
      score = jaccard(targetTokens, tokens(p.name));
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  if (bestScore < 0.25) return { product: null, score: bestScore };
  return { product: best, score: Math.round(bestScore * 100) / 100 };
}
