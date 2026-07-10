// #5152 follow-up / Phase 1 Task 1:
// `buildClientRawRequest` should no longer deep-clone the full request body on the
// normal hot path. It should keep a small, isolated preview that is good enough for
// logging/pending-request diagnostics without retaining the whole large payload.
import test from "node:test";
import assert from "node:assert/strict";
import { buildClientRawRequest } from "../../src/sse/handlers/chat.ts";

function req(body: unknown) {
  return new Request("http://x/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("buildClientRawRequest stores a compact preview instead of the full body", () => {
  const body = {
    model: "m",
    stream: true,
    messages: [
      { role: "system", content: "sys" },
      { role: "user", content: "u".repeat(5000) },
      { role: "assistant", content: "a".repeat(5000) },
      { role: "user", content: "tail".repeat(2000) },
    ],
    tools: [{ name: "t1" }, { name: "t2" }],
    metadata: { huge: "x".repeat(5000) },
  };

  const out = buildClientRawRequest(req(body), body);
  assert.notEqual(out.body, body, "preview must be isolated from the original object");
  assert.equal(out.body.model, "m");
  assert.equal(out.body.stream, true);
  assert.equal(out.body.messageCount, 4);
  assert.equal(out.body.toolCount, 2);
  assert.ok(Array.isArray(out.body.messages));
  assert.equal(out.body.messages.length, 3, "preview keeps only the first few messages");
  assert.ok(!("metadata" in out.body), "preview must not retain unrelated large payload branches");
});

test("mutating the original body after capture does not corrupt the preview snapshot", () => {
  const body = { model: "m", messages: [{ role: "user", content: "original" }] };
  const out = buildClientRawRequest(req(body), body);
  body.messages[0].content = "MUTATED";
  body.messages.push({ role: "user", content: "added" });
  assert.equal(out.body.messageCount, 1, "preview count is frozen at capture time");
  assert.equal(out.body.messages[0].content, "original", "preview content is isolated");
});

test("endpoint and headers are captured from the request", () => {
  const out = buildClientRawRequest(req({ model: "m" }), { model: "m" });
  assert.equal(out.endpoint, "/v1/chat/completions");
  assert.equal(out.headers["content-type"], "application/json");
});
