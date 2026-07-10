type ComboMessage = {
  role?: unknown;
  content?: unknown;
} & Record<string, unknown>;

type ComboBody = {
  messages?: ComboMessage[];
} & Record<string, unknown>;

const MAX_FALLBACK_TOOL_LENGTH = 2000;

export function applyFallbackLiteCompression(body: Record<string, unknown>): {
  body: Record<string, unknown>;
  compressed: boolean;
  stats: null;
} {
  const comboBody = body as ComboBody;
  if (!Array.isArray(comboBody.messages)) {
    return { body, compressed: false, stats: null };
  }

  let compressed = false;
  const messages = comboBody.messages.map((message) => {
    if (message.role !== "tool" || typeof message.content !== "string") {
      return message;
    }
    if (message.content.length <= MAX_FALLBACK_TOOL_LENGTH) {
      return message;
    }

    compressed = true;
    return {
      ...message,
      content: `${message.content.slice(0, MAX_FALLBACK_TOOL_LENGTH)}\n...[truncated]`,
    };
  });

  return {
    body: { ...comboBody, messages },
    compressed,
    stats: null,
  };
}
