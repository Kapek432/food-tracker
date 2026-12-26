export function average(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value != null);
  return present.length ? Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 100) / 100 : null;
}
