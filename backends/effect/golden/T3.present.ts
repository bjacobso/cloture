function fallback<T>(x: T | null, y: T): T {
  return x ?? y;
}
export const result = fallback("", "default");
