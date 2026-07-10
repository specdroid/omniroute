const CLIENT_RAW_REQUEST_PREVIEW_MESSAGE_LIMIT = 3;
const CLIENT_RAW_REQUEST_PREVIEW_TEXT_LIMIT = 1024;

type JsonRecord = Record<string, unknown>;

function truncatePreviewText(value: string): string {
  return value.length > CLIENT_RAW_REQUEST_PREVIEW_TEXT_LIMIT
    ? `${value.slice(0, CLIENT_RAW_REQUEST_PREVIEW_TEXT_LIMIT)}...`
    : value;
}

function previewMessageContent(content: unknown): unknown {
  if (typeof content === "string") {
    return truncatePreviewText(content);
  }
  if (Array.isArray(content)) {
    return content.map((item) => {
      if (item && typeof item === "object") {
        const block = item as JsonRecord;
        if (block.type === "text") {
          return { type: "text", text: truncatePreviewText(block.text as string) };
        }
        if (block.type === "image_url") {
          return { type: "image_url", image_url: { url: "[redacted_large_image_url]" } };
        }
        if (block.type === "image" && block.image_url?.url?.startsWith?.("data:")) {
          return { type: "image", image_url: { url: "[redacted_base64_image]" } };
        }
        // Unknown block type — keep type tag only
        return { type: block.type };
      }
      return typeof item === "string" ? truncatePreviewText(item) : item;
    });
  }
  return content;
}

function previewMessage(message: unknown): unknown {
  if (!message || typeof message !== "object") {
    return typeof message === "string" ? truncatePreviewText(message) : message;
  }

  const msg = message as JsonRecord;
  return {
    role: msg.role,
    name: msg.name,
    content: previewMessageContent(msg.content),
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
