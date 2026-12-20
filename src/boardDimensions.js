export function normalizeBoardDimension(value, fallback = 8) {
  const numeric = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  const base = Number.isFinite(numeric) ? Math.round(numeric) : fallback;
  const safeFallback = Number.isFinite(Number(fallback)) ? Math.round(Number(fallback)) : 8;
  return Math.max(4, Math.min(16, Number.isFinite(base) ? base : safeFallback));
}
