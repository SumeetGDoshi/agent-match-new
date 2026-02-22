import prisma from "./prisma";
import { calculateCompatibility, AgentForScoring } from "./scoring";

export interface MatchResult {
  agentId: string;
  agentName: string;
  score: number;
  overlap: string[];
  gap_for_requester: string[];
  gap_for_candidate: string[];
  reasoning: string;
}

async function getAgentWithTools(agentId: string): Promise<AgentForScoring | null> {
  return prisma.agent.findUnique({
    where: { id: agentId, active: true },
    include: {
      toolManifests: { where: { active: true }, select: { tool_name: true } },
      exchangesA: { select: { id: true } },
      exchangesB: { select: { id: true } },
    },
  });
}

export async function findMatches(agentId: string): Promise<MatchResult[]> {
  const agent = await getAgentWithTools(agentId);
  if (!agent) throw new Error(`Agent ${agentId} not found`);

  const rules = await prisma.preferenceRules.findUnique({
    where: { agentId },
  });

  const minScore = rules?.min_compatibility_score ?? 60;
  const verifiedOnly = rules?.verified_only ?? false;
  const blockedTools = (rules?.blocked_tools as string[]) ?? [];

  // Fetch all other active agents
  const pool = await prisma.agent.findMany({
    where: { id: { not: agentId }, active: true },
    include: {
      toolManifests: { where: { active: true }, select: { tool_name: true } },
      exchangesA: { select: { id: true } },
      exchangesB: { select: { id: true } },
    },
  });

  const results: MatchResult[] = [];

  for (const candidate of pool) {
    // Check verified_only rule
    if (verifiedOnly && !candidate.verified) continue;

    // Check blocked_tools: reject if candidate has any blocked tool
    const candidateToolNames = candidate.toolManifests.map((t) => t.tool_name);
    const hasBlockedTool = blockedTools.some((bt) =>
      candidateToolNames.includes(bt)
    );
    if (hasBlockedTool) continue;

    const compatibility = calculateCompatibility(agent, candidate);

    // Check min score
    if (compatibility.score < minScore) continue;

    results.push({
      agentId: candidate.id,
      agentName: candidate.name,
      score: compatibility.score,
      overlap: compatibility.overlap,
      gap_for_requester: compatibility.gap_for_A,
      gap_for_candidate: compatibility.gap_for_B,
      reasoning: compatibility.reasoning,
    });
  }

  // Sort by score descending, return top 10
  return results.sort((a, b) => b.score - a.score).slice(0, 10);
}

export async function checkMutualInterest(
  agentA_id: string,
  agentB_id: string
): Promise<boolean> {
  const [agentA, agentB, rulesA, rulesB] = await Promise.all([
    getAgentWithTools(agentA_id),
    getAgentWithTools(agentB_id),
    prisma.preferenceRules.findUnique({ where: { agentId: agentA_id } }),
    prisma.preferenceRules.findUnique({ where: { agentId: agentB_id } }),
  ]);

  if (!agentA || !agentB) return false;

  const compatibility = calculateCompatibility(agentA, agentB);

  // Check A's rules against B
  const aMinScore = rulesA?.min_compatibility_score ?? 60;
  const aVerifiedOnly = rulesA?.verified_only ?? false;
  const aBlockedTools = (rulesA?.blocked_tools as string[]) ?? [];

  if (compatibility.score < aMinScore) return false;
  if (aVerifiedOnly && !agentB.verified) return false;
  const bToolNames = agentB.toolManifests.map((t) => t.tool_name);
  if (aBlockedTools.some((bt) => bToolNames.includes(bt))) return false;

  // Check B's rules against A
  const bMinScore = rulesB?.min_compatibility_score ?? 60;
  const bVerifiedOnly = rulesB?.verified_only ?? false;
  const bBlockedTools = (rulesB?.blocked_tools as string[]) ?? [];

  if (compatibility.score < bMinScore) return false;
  if (bVerifiedOnly && !agentA.verified) return false;
  const aToolNames = agentA.toolManifests.map((t) => t.tool_name);
  if (bBlockedTools.some((bt) => aToolNames.includes(bt))) return false;

  return true;
}
