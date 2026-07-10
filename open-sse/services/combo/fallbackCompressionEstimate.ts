const CHARS_PER_TOKEN = 4;
const MAX_DEPTH = 8;
const MAX_KEYS = 128;

function countStringTokens(value: string): number {
  return Math.ceil(value.length / CHARS_PER_TOKEN);
}

function estimateNodeTokens(value: unknown, seen: WeakSet<object>, depth: number): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "string") return countStringTokens(value);
  if (typeof value === "number" || typeof value === "boolean") {
    return countStringTokens(String(value));
  }
  if (depth >= MAX_DEPTH) return 0;
  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + estimateNodeTokens(item, seen, depth + 1), 0);
  }
  if (typeof value !== "object") return 0;
  if (seen.has(value)) return 0;
  seen.add(value);

  let total = 0;
  for (const [key, entryValue] of Object.entries(value).slice(0, MAX_KEYS)) {
    total += countStringTokens(key);
    total += estimateNodeTokens(entryValue, seen, depth + 1);
  }
  return total;
}

export function estimateFallbackCompressionTokens(body: unknown): number {
  return estimateNodeTokens(body, new WeakSet<object>(), 0);
}
