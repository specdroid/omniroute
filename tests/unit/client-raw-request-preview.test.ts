import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildClientRawRequestPreview } from "../../src/sse/handlers/clientRawRequestPreview";

describe("buildClientRawRequestPreview", () => {
  it("should return string content truncated", () => {
    const result = buildClientRawRequestPreview({
      model: "gpt-4o",
      messages: [{ role: "user", content: "hello" }],
    }) as Record<string, unknown>;

    const msgs = result.messages as { content: unknown }[];
    assert.equal(msgs[0].content, "hello");
  });

  it("should truncate string content longer than 1024 chars", () => {
    const long = "x".repeat(2000);
    const result = buildClientRawRequestPreview({
      model: "gpt-4o",
      messages: [{ role: "user", content: long }],
    }) as Record<string, unknown>;

    const msgs = result.messages as { content: string }[];
    assert.ok(msgs[0].content.length < 2000);
    assert.ok(msgs[0].content.endsWith("..."));
  });

  it("should preview text blocks in array content", () => {
    const result = buildClientRawRequestPreview({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: "describe this image" }],
        },
      ],
    }) as Record<string, unknown>;

    const msgs = result.messages as { content: unknown[] }[];
    const blocks = msgs[0].content;
    assert.equal((blocks[0] as Record<string, unknown>).type, "text");
    assert.equal((blocks[0] as Record<string, unknown>).text, "describe this image");
  });

  it("should redact image_url base64 payload in array content", () => {
    const bigBase64 = "data:image/png;base64," + "A".repeat(50000);
    const result = buildClientRawRequestPreview({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "what is this?" },
            { type: "image_url", image_url: { url: bigBase64 } },
          ],
        },
      ],
    }) as Record<string, unknown>;

    const msgs = result.messages as { content: unknown[] }[];
    const blocks = msgs[0].content;
    assert.equal((blocks[0] as Record<string, unknown>).type, "text");
    const imgBlock = blocks[1] as Record<string, unknown>;
    assert.equal(imgBlock.type, "image_url");
    const imgUrl = (imgBlock.image_url as Record<string, unknown>).url as string;
    assert.ok(
      imgUrl === "[redacted_large_image_url]",
      `Expected redacted placeholder, got: ${imgUrl.slice(0, 80)}`
    );
  });

  it("should keep only type tag for unknown block types", () => {
    const result = buildClientRawRequestPreview({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [{ type: "tool_result", content: "some tool output", tool_use_id: "tu_abc" }],
        },
      ],
    }) as Record<string, unknown>;

    const msgs = result.messages as { content: unknown[] }[];
    const block = msgs[0].content[0] as Record<string, unknown>;
    assert.equal(block.type, "tool_result");
    assert.equal(block.content, undefined);
    assert.equal(block.tool_use_id, undefined);
  });

  it("should limit preview to first 3 messages", () => {
    const result = buildClientRawRequestPreview({
      model: "gpt-4o",
      messages: [
        { role: "user", content: "msg1" },
        { role: "assistant", content: "msg2" },
        { role: "user", content: "msg3" },
        { role: "assistant", content: "msg4" },
        { role: "user", content: "msg5" },
      ],
    }) as Record<string, unknown>;

    assert.equal(result.messageCount, 5);
    assert.equal((result.messages as unknown[]).length, 3);
  });

  it("should include scalar top-level fields", () => {
    const result = buildClientRawRequestPreview({
      model: "gpt-4o-mini",
      stream: true,
      max_tokens: 512,
      temperature: 0.7,
      reasoning_effort: "high",
      messages: [],
    }) as Record<string, unknown>;

    assert.equal(result.model, "gpt-4o-mini");
    assert.equal(result.stream, true);
    assert.equal(result.max_tokens, 512);
    assert.equal(result.temperature, 0.7);
    assert.equal(result.reasoning_effort, "high");
  });
});
