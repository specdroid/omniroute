const CLIENT_RAW_REQUEST_PREVIEW_MESSAGE_LIMIT = 3;
const CLIENT_RAW_REQUEST_PREVIEW_TEXT_LIMIT = 1024;

type JsonRecord = Record<string, unknown>;

function truncatePreviewText(value: string): string {
  return value.length > CLIENT_RAW_REQUEST_PREVIEW_TEXT_LIMIT
    ? `${value.slice(0, CLIENT_RAW_REQUEST_PREVIEW_TEXT_LIMIT)}...`
    : value;
}

function previewMessage(message: unknown): unknown {
  if (!message || typeof message !== "object") {
    return typeof message === "string" ? truncatePreviewText(message) : message;
  }

  const msg = message as JsonRecord;
  return {
    role: msg.role,
    name: msg.name,
    content:
      typeof msg.content === "string"
        ? truncatePreviewText(msg.content)
        : Array.isArray(msg.content)
          ? { itemCount: msg.content.length }
          : msg.content,
  };
}

export function buildClientRawRequestPreview(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  if (Array.isArray(body)) return { itemCount: body.length };

  const record = body as JsonRecord;
  const preview: JsonRecord = {};

  if (typeof record.model === "string") preview.model = record.model;
  if (typeof record.stream === "boolean") preview.stream = record.stream;
  if (record.max_tokens !== undefined) preview.max_tokens = record.max_tokens;
  if (record.temperature !== undefined) preview.temperature = record.temperature;
  if (record.reasoning_effort !== undefined) preview.reasoning_effort = record.reasoning_effort;

  if (Array.isArray(record.messages)) {
    preview.messageCount = record.messages.length;
    preview.messages = record.messages
      .slice(0, CLIENT_RAW_REQUEST_PREVIEW_MESSAGE_LIMIT)
      .map(previewMessage);
  }

  if (Array.isArray(record.tools)) preview.toolCount = record.tools.length;

  if (record.input !== undefined) {
    preview.input =
      typeof record.input === "string"
        ? truncatePreviewText(record.input)
        : Array.isArray(record.input)
          ? { itemCount: record.input.length }
          : "[non-string-input]";
  }

  return preview;
}
