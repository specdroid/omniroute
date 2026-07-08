// Database connections read cache benchmark.
// Setup a large database of 200 connections and benchmark cached vs uncached reads.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbInstance, getDbInstance } from "../../src/lib/db/core.ts";
import { createProviderConnection, getProviderConnections as getRawConnections } from "../../src/lib/db/providers.ts";
import { getCachedProviderConnections as getCachedConnections, invalidateDbCache } from "../../src/lib/db/readCache.ts";

const TEST_DATA_DIR = fs.mkdtempSync(
  path.join(os.tmpdir(), "omniroute-db-bench-")
);
process.env.DATA_DIR = TEST_DATA_DIR;

interface DbLike {
  prepare: (sql: string) => { run: () => void };
}

async function setupDatabase(count: number): Promise<void> {
  resetDbInstance();
  if (fs.existsSync(TEST_DATA_DIR)) {
    fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(TEST_DATA_DIR, { recursive: true });

  console.log(`Populating database with ${count} mock connections...`);
  
  const db = getDbInstance() as unknown as DbLike;
  
  db.prepare("BEGIN TRANSACTION").run();
  try {
    for (let i = 0; i < count; i++) {
      const id = i;
      await createProviderConnection({
        provider: id % 2 === 0 ? "antigravity" : "codex",
        authType: id % 3 === 0 ? "oauth" : "apikey",
        name: `Connection-${id}`,
        email: `connection-${id}@example.com`,
        apiKey: `key-${id}-super-long`,
        accessToken: `token-${id}-oauth-bearer`,
        refreshToken: `refresh-${id}-single-use`,
        isActive: true,
        priority: id % 10,
      });
    }
    db.prepare("COMMIT").run();
  } catch (err) {
    db.prepare("ROLLBACK").run();
    throw err;
  }
  console.log("Database population complete.");
}

async function benchmark(iterations: number): Promise<void> {
  const connectionCount = 200;
  await setupDatabase(connectionCount);

  console.log(`\nRunning benchmark with ${iterations} iterations...`);

  // 1. Uncached Direct SQLite Query + Decryption
  console.log("Measuring UNCACHED database reads (direct SQLite query + decryption)...");
  const uncachedStart = Date.now();
  for (let i = 0; i < iterations; i++) {
    const conns = await getRawConnections({ authType: "oauth", isActive: true });
    if (conns.length === 0) {
      throw new Error("Sanity check failed: no connections returned");
    }
  }
  const uncachedDuration = Date.now() - uncachedStart;
  const uncachedAvg = uncachedDuration / iterations;

  // 2. Cached Memory reads
  console.log("Measuring CACHED in-memory reads (5s TTL cache)...");
  invalidateDbCache(); // Start fresh
  const cachedStart = Date.now();
  for (let i = 0; i < iterations; i++) {
    const conns = await getCachedConnections({ authType: "oauth", isActive: true });
    if (conns.length === 0) {
      throw new Error("Sanity check failed: no connections returned");
    }
  }
  const cachedDuration = Date.now() - cachedStart;
  const cachedAvg = cachedDuration / iterations;

  // Output formatting
  const speedup = (uncachedDuration / cachedDuration).toFixed(2);
  
  console.log("\n# Database Connections Read Cache Benchmark Result (200 connections)\n");
  console.log("| Metric | Uncached Read (Direct) | Cached Read (In-Memory) | Improvement |");
  console.log("| :--- | :--- | :--- | :--- |");
  console.log(`| Total Time (${iterations} runs) | ${uncachedDuration} ms | ${cachedDuration} ms | **${speedup}x faster** |`);
  console.log(`| Avg Latency / query | ${uncachedAvg.toFixed(4)} ms | ${cachedAvg.toFixed(4)} ms | |`);
  console.log(`| Throughput (ops/sec) | ${(1000 / uncachedAvg).toFixed(2)} | ${(1000 / cachedAvg).toFixed(2)} | |`);
  
  console.log("\nBenchmark completed successfully.");
}

const runCount = parseInt(process.env.BENCH_RUNS || "100", 10);
benchmark(runCount)
  .then(() => {
    resetDbInstance();
    fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
  })
  .catch((err) => {
    console.error("Benchmark failed:", err);
    process.exitCode = 1;
  });
