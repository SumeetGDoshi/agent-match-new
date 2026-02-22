export interface AgentForScoring {
  id: string;
  verified: boolean;
  toolManifests: { tool_name: string }[];
  exchangesA?: { id: string }[];
  exchangesB?: { id: string }[];
}

export interface CompatibilityResult {
  score: number;
  overlap: string[];
  gap_for_A: string[];
  gap_for_B: string[];
  reasoning: string;
}

export function calculateCompatibility(
  agentA: AgentForScoring,
  agentB: AgentForScoring
): CompatibilityResult {
  const toolsA = new Set(agentA.toolManifests.map((t) => t.tool_name));
  const toolsB = new Set(agentB.toolManifests.map((t) => t.tool_name));

  // Overlap: tools both agents have
  const overlap = [...toolsA].filter((t) => toolsB.has(t));

  // Gap: tools A can gain from B
  const gap_for_A = [...toolsB].filter((t) => !toolsA.has(t));

  // Gap: tools B can gain from A
  const gap_for_B = [...toolsA].filter((t) => !toolsB.has(t));

  // Scoring
  const base_score = 50;

  // Overlap weight: -10 per overlapping tool, max -30
  const overlap_weight = Math.min(overlap.length * 10, 30);

  // Gap weight: +15 per new tool (average of both directions), max +60
  const avg_gap = (gap_for_A.length + gap_for_B.length) / 2;
  const gap_weight = Math.min(avg_gap * 15, 60);

  // Trust weight
  const exchangeCount =
    (agentA.exchangesA?.length ?? 0) +
    (agentA.exchangesB?.length ?? 0) +
    (agentB.exchangesA?.length ?? 0) +
    (agentB.exchangesB?.length ?? 0);

  let trust_weight = 0;
  if (agentA.verified && agentB.verified) trust_weight += 20;
  else if (agentA.verified || agentB.verified) trust_weight += 10;
  trust_weight += Math.min(exchangeCount, 20);

  const raw_score = base_score + gap_weight - overlap_weight + trust_weight;
  const score = Math.max(0, Math.min(100, Math.round(raw_score)));

  const reasoning = [
    `Base: ${base_score}`,
    `Gap bonus: +${gap_weight.toFixed(0)} (${gap_for_A.length} tools A gains, ${gap_for_B.length} tools B gains)`,
    `Overlap penalty: -${overlap_weight} (${overlap.length} shared tools)`,
    `Trust bonus: +${trust_weight} (verified: ${agentA.verified && agentB.verified ? "both" : agentA.verified || agentB.verified ? "one" : "none"}, ${exchangeCount} past exchanges)`,
    `Final: ${score}/100`,
  ].join(" | ");

  return { score, overlap, gap_for_A, gap_for_B, reasoning };
}
