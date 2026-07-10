// Tests for getProviderConnections authType filtering and tokenHealthCheck case-insensitive matching.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbInstance } from "../../src/lib/db/core.ts";
import { createProviderConnection, getProviderConnections } from "../../src/lib/db/providers.ts";
import { checkConnection } from "../../src/lib/tokenHealthCheck.ts";
import { PROVIDERS } from "../../open-sse/config/constants.ts";

const TEST_DATA_DIR = fs.mkdtempSync(
  path.join(os.tmpdir(), "omniroute-hci-filtering-")
);
process.env.DATA_DIR = TEST_DATA_DIR;

async function resetStorage(): Promise<void> {
  resetDbInstance();
  // Safe directory cleanup without real timer delay
  if (fs.existsSync(TEST_DATA_DIR)) {
    fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(TEST_DATA_DIR, { recursive: true });
}

test.after(() => {
  resetDbInstance();
  fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
});

interface PatchedProviderConfig {
  tokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
}

// Helper to patch the global PROVIDERS registry map for the duration of a test block
async function withPatchedProvider(
  providerId: string,
  config: PatchedProviderConfig,
  fn: () => Promise<void>
): Promise<void> {
  const hadOwnConfig = Object.prototype.hasOwnProperty.call(PROVIDERS, providerId);
  const previousConfig = hadOwnConfig ? PROVIDERS[providerId] : undefined;
  PROVIDERS[providerId] = config;

  try {
    await fn();
  } finally {
    if (hadOwnConfig) {
      PROVIDERS[providerId] = previousConfig;
    } else {
      delete PROVIDERS[providerId];
    }
  }
}

test("getProviderConnections filters by authType correctly at the database level", async () => {
  await resetStorage();

  // Create an oauth connection
  await createProviderConnection({
    provider: "antigravity",
    authType: "oauth",
    name: "Antigravity OAuth",
    email: "oauth@example.com",
    isActive: true,
  });

  // Create an apikey connection
  await createProviderConnection({
    provider: "antigravity",
    authType: "apikey",
    name: "Antigravity APIKey",
    email: "apikey@example.com",
    isActive: true,
  });
  // Query only oauth connections
  const oauthConnections = await getProviderConnections({ authType: "oauth", isActive: true });
  assert.ok(oauthConnections.length > 0);
  assert.ok(oauthConnections.every((c) => c.authType === "oauth"), "All returned connections must be oauth");

  // Query only apikey connections
  const apikeyConnections = await getProviderConnections({ authType: "apikey", isActive: true });
  assert.ok(apikeyConnections.length > 0);
  assert.ok(apikeyConnections.every((c) => c.authType === "apikey"), "All returned connections must be apikey");
  assert.equal(apikeyConnections[0]?.authType, "apikey");
});

test("checkConnection correctly identifies mixed-case rotating providers as rotating and skips interval refresh", async () => {
  await resetStorage();

  // "Codex" is mixed case, but "codex" is in ROTATING_REFRESH_PROVIDERS.
  // Because it is a rotating provider and has no known expiry, it should skip interval-based refresh.
  const providerId = "Codex";

  await withPatchedProvider(
    providerId,
    {
      tokenUrl: "https://example.com/oauth/token",
      clientId: "codex-client-id",
      clientSecret: "codex-client-secret",
    },
    async () => {
      const connection = await createProviderConnection({
        provider: providerId,
        authType: "oauth",
        name: "Mixed Case Codex Account",
        email: "codex-mixed-case@example.com",
        accessToken: "codex-access",
        refreshToken: "codex-refresh",
        isActive: true,
      });

      // Set the last check to be 2 hours ago (interval is 60 minutes)
      const staleCheckTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      await createProviderConnection({
        ...connection,
        id: connection.id,
        lastHealthCheckAt: staleCheckTime,
      });

      // Execute checkConnection. Since it's a rotating provider (case-insensitive matches "codex"),
      // it should NOT attempt an interval-based refresh (so checkConnection returns false).
      const didRefresh = await checkConnection(connection);
      assert.strictEqual(didRefresh, false, "Should not refresh rotating provider by interval");
    }
  );
});
