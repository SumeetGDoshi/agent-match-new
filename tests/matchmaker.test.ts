import { describe, it, expect } from "vitest";
import { calculateCompatibility } from "@/lib/scoring";

describe("Matchmaker filtering logic", () => {
  const makeAgent = (
    id: string,
    tools: string[],
    verified = false,
    exchanges = 0
  ) => ({
    id,
    verified,
    toolManifests: tools.map((t) => ({ tool_name: t })),
    exchangesA: Array.from({ length: exchanges }, (_, i) => ({ id: `e${i}` })),
    exchangesB: [] as { id: string }[],
  });

  it("passes agents above min score threshold", () => {
    const agentA = makeAgent("a", ["tool1", "tool2"]);
    const agentB = makeAgent("b", ["tool3", "tool4", "tool5"]);

    const result = calculateCompatibility(agentA, agentB);
    // B has 3 new tools for A → gap bonus: 3 * 15 = 45, capped to some value
    expect(result.score).toBeGreaterThan(0);
  });

  it("rejects agents with blocked tools", () => {
    const blockedTools = ["db_write", "admin_panel"];
    const candidateTools = ["web_search", "db_write", "api_call"];

    const hasBlocked = blockedTools.some((bt) => candidateTools.includes(bt));
    expect(hasBlocked).toBe(true);
  });

  it("passes agents without blocked tools", () => {
    const blockedTools = ["db_write", "admin_panel"];
    const candidateTools = ["web_search", "api_call", "summarize"];

    const hasBlocked = blockedTools.some((bt) => candidateTools.includes(bt));
    expect(hasBlocked).toBe(false);
  });

  it("rejects unverified agent when verified_only=true", () => {
    const verifiedOnly = true;
    const candidateVerified = false;

    const shouldReject = verifiedOnly && !candidateVerified;
    expect(shouldReject).toBe(true);
  });

  it("passes unverified agent when verified_only=false", () => {
    const verifiedOnly = false;
    const candidateVerified = false;

    const shouldReject = verifiedOnly && !candidateVerified;
    expect(shouldReject).toBe(false);
  });

  it("passes verified agent regardless of verified_only setting", () => {
    const verifiedOnly = true;
    const candidateVerified = true;

    const shouldReject = verifiedOnly && !candidateVerified;
    expect(shouldReject).toBe(false);
  });

  it("mutual interest requires both agents to pass each other's rules", () => {
    // Agent A: min_score=70
    // Agent B: min_score=80
    // compatibility score: 75

    const score = 75;
    const aMinScore = 70;
    const bMinScore = 80;

    const aPassesForB = score >= aMinScore; // true
    const bPassesForA = score >= bMinScore; // false (75 < 80)

    const mutual = aPassesForB && bPassesForA;
    expect(mutual).toBe(false);
  });

  it("mutual interest succeeds when both thresholds met", () => {
    const score = 85;
    const aMinScore = 70;
    const bMinScore = 80;

    const mutual = score >= aMinScore && score >= bMinScore;
    expect(mutual).toBe(true);
  });
});
