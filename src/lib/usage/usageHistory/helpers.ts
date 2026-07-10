/**
 * Pure, stateless helpers extracted from usageHistory.ts.
 * No DB access, no module-level state — safe to import anywhere.
 */

type JsonRecord = Record<string, unknown>;

export function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

export function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

export function normalizeServiceTier(value: unknown): string {
  const tier = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (tier === "priority" || tier === "fast") return "priority";
  if (tier === "flex") return "flex";
  return "standard";
}

export function toNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const bounded = Math.max(0, Math.min(1, p));
  const idx = Math.round((sortedValues.length - 1) * bounded);
  return sortedValues[idx] ?? sortedValues[sortedValues.length - 1];
}

export function stdDev(values: number[], avg: number): number {
  if (values.length <= 1) return 0;
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(Math.max(0, variance));
}

export const MAX_PREVIEW_DEPTH = 6;
export const MAX_PREVIEW_STRING = 1200;
export const MAX_PREVIEW_ARRAY_ITEMS = 12;
export const MAX_PREVIEW_OBJECT_KEYS = 24;

const PENDING_PREVIEW_MESSAGE_LIMIT = 1;
const PENDING_PREVIEW_STRING_LIMIT = 256;
const PENDING_SENSITIVE_KEYS: Record<string, true> = {
  authorization: true,
  Authorization: true,
  api_key: true,
  apiKey: true,
  "api-key": true,
  token: true,
  access_token: true,
  refresh_token: true,
  password: true,
  secret: true,
};

function truncatePendingPreviewText(value: string): string {
  return value.length > PENDING_PREVIEW_STRING_LIMIT
    ? `${value.slice(0, PENDING_PREVIEW_STRING_LIMIT)}...`
    : value;
}

function compactPendingMessagePreview(message: unknown): unknown {
  if (!message || typeof message !== "object") {
    return typeof message === "string" ? truncatePendingPreviewText(message) : message;
  }

  const record = message as JsonRecord;
  const preview: JsonRecord = {};
  if (record.role !== undefined) preview.role = record.role;
  if (record.name !== undefined) preview.name = record.name;
  if (record.content !== undefined) {
    preview.content =
      typeof record.content === "string"
        ? truncatePendingPreviewText(record.content)
        : Array.isArray(record.content)
          ? { itemCount: record.content.length }
          : "[non-string-content]";
  }
  return preview;
}

function appendCompactPendingPreviewField(
  preview: JsonRecord,
  key: string,
  entryValue: unknown
): void {
  if (PENDING_SENSITIVE_KEYS[key]) {
    preview[key] = "[REDACTED]";
    return;
  }
  if (key === "messages" && Array.isArray(entryValue)) {
    preview.messageCount = entryValue.length;
    preview.messages = entryValue
      .slice(0, PENDING_PREVIEW_MESSAGE_LIMIT)
      .map(compactPendingMessagePreview);
    return;
  }
  if (key === "tools" && Array.isArray(entryValue)) {
    preview.toolCount = entryValue.length;
    return;
  }
  if (typeof entryValue === "string") {
    preview[key] = truncatePendingPreviewText(entryValue);
    return;
  }
  if (typeof entryValue === "number" || typeof entryValue === "boolean" || entryValue === null) {
    preview[key] = entryValue;
  }
}

export function compactPendingPayloadPreview(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return truncatePendingPreviewText(value);
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return { itemCount: value.length };

  const record = value as JsonRecord;
  const preview: JsonRecord = {};

  for (const [key, entryValue] of Object.entries(record)) {
    appendCompactPendingPreviewField(preview, key, entryValue);
  }

  return preview;
}

export function truncatePendingPreview(value: unknown, depth = 0): unknown {
  if (depth >= MAX_PREVIEW_DEPTH) {
    return "[TRUNCATED_DEPTH]";
  }

  if (typeof value === "string") {
    return value.length > MAX_PREVIEW_STRING ? `${value.slice(0, MAX_PREVIEW_STRING)}...` : value;
  }

  if (Array.isArray(value)) {
    const preview = value
      .slice(0, MAX_PREVIEW_ARRAY_ITEMS)
      .map((item) => truncatePendingPreview(item, depth + 1));
    if (value.length > MAX_PREVIEW_ARRAY_ITEMS) {
      preview.push({ _truncatedItems: value.length - MAX_PREVIEW_ARRAY_ITEMS });
    }
    return preview;
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const entries = Object.entries(value as JsonRecord);
  const truncatedEntries = entries
    .slice(0, MAX_PREVIEW_OBJECT_KEYS)
    .map(([key, entryValue]) => [key, truncatePendingPreview(entryValue, depth + 1)]);
  const preview = Object.fromEntries(truncatedEntries);

  if (entries.length > MAX_PREVIEW_OBJECT_KEYS) {
    preview._truncatedKeys = entries.length - MAX_PREVIEW_OBJECT_KEYS;
  }

  return preview;
}
