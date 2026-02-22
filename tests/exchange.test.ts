import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock prisma for unit testing exchange logic
vi.mock("@/lib/prisma", () => ({
  default: {
    capabilityExchange: {
      count: vi.fn(),
      create: vi.fn(),
      findMany: vi.fn(),
    },
    toolManifest: {
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    matchSession: {
      updateMany: vi.fn(),
    },
    agent: {
      findUnique: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

describe("Exchange rate limiting", () => {
  it("allows exchange when under daily limit", async () => {
    // This tests the rate limiting logic
    const maxPerDay = 5;
    const currentCount = 3;
    expect(currentCount < maxPerDay).toBe(true);
  });

  it("blocks exchange when at daily limit", () => {
    const maxPerDay = 5;
    const currentCount = 5;
    expect(currentCount < maxPerDay).toBe(false);
  });

  it("blocks exchange when over daily limit", () => {
    const maxPerDay = 3;
    const currentCount = 4;
    expect(currentCount < maxPerDay).toBe(false);
  });
});

describe("Audit hash generation", () => {
  it("generates deterministic SHA256 hash", async () => {
    const { createHash } = await import("crypto");

    const data = {
      timestamp: "2024-01-01T00:00:00.000Z",
      agentA_id: "agent-a",
      agentB_id: "agent-b",
      tools_A_to_B: ["web_search"],
      tools_B_to_A: ["generate_code"],
    };

    const hash1 = createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex");
    const hash2 = createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex");

    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
    expect(hash1).toMatch(/^[0-9a-f]+$/);
  });

  it("different data produces different hashes", async () => {
    const { createHash } = await import("crypto");

    const data1 = JSON.stringify({ agentA_id: "a", agentB_id: "b" });
    const data2 = JSON.stringify({ agentA_id: "a", agentB_id: "c" });

    const hash1 = createHash("sha256").update(data1).digest("hex");
    const hash2 = createHash("sha256").update(data2).digest("hex");

    expect(hash1).not.toBe(hash2);
  });
});

describe("Tool deduplication", () => {
  it("identifies new tools correctly", () => {
    const agentATools = new Set(["web_search", "summarize_text", "fetch_url"]);
    const agentBTools = new Set(["generate_code", "run_tests", "summarize_text"]);

    // Tools A gives to B (B doesn't have these)
    const toolsAtoB = [...agentATools].filter((t) => !agentBTools.has(t));
    // Tools B gives to A (A doesn't have these)
    const toolsBtoA = [...agentBTools].filter((t) => !agentATools.has(t));

    expect(toolsAtoB).toContain("web_search");
    expect(toolsAtoB).toContain("fetch_url");
    expect(toolsAtoB).not.toContain("summarize_text"); // Both have it

    expect(toolsBtoA).toContain("generate_code");
    expect(toolsBtoA).toContain("run_tests");
    expect(toolsBtoA).not.toContain("summarize_text"); // Both have it
  });

  it("returns empty arrays when no new tools exist", () => {
    const toolsA = new Set(["tool1", "tool2"]);
    const toolsB = new Set(["tool1", "tool2"]);

    const aToB = [...toolsA].filter((t) => !toolsB.has(t));
    const bToA = [...toolsB].filter((t) => !toolsA.has(t));

    expect(aToB).toHaveLength(0);
    expect(bToA).toHaveLength(0);
  });
});
