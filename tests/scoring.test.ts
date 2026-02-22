import { describe, it, expect } from "vitest";
import { calculateCompatibility } from "@/lib/scoring";

function makeAgent(
  id: string,
  tools: string[],
  verified = false,
  exchanges = 0
) {
  return {
    id,
    verified,
    toolManifests: tools.map((t) => ({ tool_name: t })),
    exchangesA: Array.from({ length: Math.floor(exchanges / 2) }, (_, i) => ({
      id: `ea-${i}`,
    })),
    exchangesB: Array.from({ length: Math.ceil(exchanges / 2) }, (_, i) => ({
      id: `eb-${i}`,
    })),
  };
}

describe("calculateCompatibility", () => {
  it("returns score in 0-100 range", () => {
    const a = makeAgent("a", ["tool1", "tool2"]);
    const b = makeAgent("b", ["tool3", "tool4"]);
    const result = calculateCompatibility(a, b);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("high gap means high score", () => {
    const a = makeAgent("a", ["tool1", "tool2"]);
    const b = makeAgent("b", ["tool3", "tool4", "tool5", "tool6"]);
    const result = calculateCompatibility(a, b);
    expect(result.score).toBeGreaterThan(60);
  });

  it("100% overlap means low score", () => {
    const a = makeAgent("a", ["tool1", "tool2", "tool3"]);
    const b = makeAgent("b", ["tool1", "tool2", "tool3"]);
    const result = calculateCompatibility(a, b);
    expect(result.score).toBeLessThan(60);
  });

  it("no overlap means higher score than full overlap", () => {
    const a = makeAgent("a", ["tool1", "tool2"]);
    const b_no_overlap = makeAgent("b", ["tool3", "tool4"]);
    const b_full_overlap = makeAgent("c", ["tool1", "tool2"]);

    const noOverlap = calculateCompatibility(a, b_no_overlap);
    const fullOverlap = calculateCompatibility(a, b_full_overlap);

    expect(noOverlap.score).toBeGreaterThan(fullOverlap.score);
  });

  it("verified agents get higher trust score", () => {
    const a_verified = makeAgent("a", ["tool1"], true);
    const b_verified = makeAgent("b", ["tool2"], true);
    const a_unverified = makeAgent("c", ["tool1"], false);
    const b_unverified = makeAgent("d", ["tool2"], false);

    const verifiedScore = calculateCompatibility(a_verified, b_verified).score;
    const unverifiedScore = calculateCompatibility(
      a_unverified,
      b_unverified
    ).score;

    expect(verifiedScore).toBeGreaterThan(unverifiedScore);
  });

  it("identifies correct overlap and gap tools", () => {
    const a = makeAgent("a", ["tool1", "tool2", "tool3"]);
    const b = makeAgent("b", ["tool2", "tool3", "tool4"]);

    const result = calculateCompatibility(a, b);

    expect(result.overlap).toContain("tool2");
    expect(result.overlap).toContain("tool3");
    expect(result.gap_for_A).toContain("tool4");
    expect(result.gap_for_B).toContain("tool1");
    expect(result.gap_for_A).not.toContain("tool1");
    expect(result.gap_for_B).not.toContain("tool4");
  });

  it("handles empty tool manifests", () => {
    const a = makeAgent("a", []);
    const b = makeAgent("b", []);
    const result = calculateCompatibility(a, b);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.overlap).toHaveLength(0);
  });

  it("exchange history contributes to trust score", () => {
    const a_experienced = makeAgent("a", ["tool1"], false, 10);
    const b_experienced = makeAgent("b", ["tool2"], false, 10);
    const a_new = makeAgent("c", ["tool1"], false, 0);
    const b_new = makeAgent("d", ["tool2"], false, 0);

    const experiencedScore = calculateCompatibility(
      a_experienced,
      b_experienced
    ).score;
    const newScore = calculateCompatibility(a_new, b_new).score;

    expect(experiencedScore).toBeGreaterThan(newScore);
  });

  it("score is clamped to 100 maximum", () => {
    // Many tools gap + verified + many exchanges should not exceed 100
    const a = makeAgent("a", [], true, 20);
    const b = makeAgent(
      "b",
      Array.from({ length: 10 }, (_, i) => `tool${i}`),
      true,
      20
    );
    const result = calculateCompatibility(a, b);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("score is clamped to 0 minimum", () => {
    // Identical large tool sets should not go below 0
    const tools = Array.from({ length: 10 }, (_, i) => `tool${i}`);
    const a = makeAgent("a", tools, false, 0);
    const b = makeAgent("b", tools, false, 0);
    const result = calculateCompatibility(a, b);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it("provides reasoning string", () => {
    const a = makeAgent("a", ["tool1"]);
    const b = makeAgent("b", ["tool2"]);
    const result = calculateCompatibility(a, b);
    expect(result.reasoning).toContain("Base:");
    expect(result.reasoning).toContain("Final:");
  });
});
