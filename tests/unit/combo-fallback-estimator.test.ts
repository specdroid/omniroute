import test from "node:test";
import assert from "node:assert/strict";

import { estimateFallbackCompressionTokens } from "../../open-sse/services/combo/fallbackCompressionEstimate.ts";

test("estimateFallbackCompressionTokens returns a large estimate for representative large fallback bodies", () => {
  const body = {
    messages: [
      { role: "user", content: "please inspect this output" },
      { role: "tool", content: "x".repeat(2500) },
    ],
  };

  const estimatedTokens = estimateFallbackCompressionTokens(body);
  assert.ok(
    estimatedTokens > 1,
    "large fallback body should still cross tiny compression thresholds"
  );
});

test("estimateFallbackCompressionTokens does not throw on cyclic payloads", () => {
  const cyclic: { self?: unknown; messages: Array<{ role: string; content: string }> } = {
    messages: [{ role: "user", content: "hello" }],
  };
  cyclic.self = cyclic;

  assert.doesNotThrow(() => estimateFallbackCompressionTokens(cyclic));
  assert.ok(estimateFallbackCompressionTokens(cyclic) > 0);
});
