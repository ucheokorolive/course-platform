export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * A creator's "usual views": the median impressions of their recent original posts,
 * leaving out the post being judged so a single viral post can't inflate its own baseline.
 * Returns null when there isn't enough history to judge fairly.
 */
export function usualViews(
  history: { id: string; impressions: number }[],
  excludeId: string,
  minPosts = 5,
): number | null {
  const others = history.filter((p) => p.id !== excludeId).map((p) => p.impressions);
  if (others.length < minPosts) return null;
  const m = median(others);
  return m > 0 ? m : null;
}

export function multiple(impressions: number, usual: number): number {
  return impressions / usual;
}

export function tier(mult: number): string {
  if (mult >= 20) return "20x+";
  if (mult >= 10) return "10-20x";
  return `${mult.toFixed(1)}x`;
}
