import prisma from "./prisma";
import { calculateCompatibility } from "./scoring";
import { checkMutualInterest } from "./matchmaker";
import { executeExchange } from "./exchange";

export interface HeartbeatResult {
  agentsProcessed: number;
  matchesProposed: number;
  exchangesExecuted: number;
  errors: string[];
  timestamp: string;
}

export async function runHeartbeat(): Promise<HeartbeatResult> {
  const result: HeartbeatResult = {
    agentsProcessed: 0,
    matchesProposed: 0,
    exchangesExecuted: 0,
    errors: [],
    timestamp: new Date().toISOString(),
  };

  try {
    // Fetch all active agents with their tools and rules in one query
    const agents = await prisma.agent.findMany({
      where: { active: true },
      include: {
        toolManifests: { where: { active: true }, select: { tool_name: true } },
        preferenceRules: true,
        exchangesA: { select: { id: true } },
        exchangesB: { select: { id: true } },
      },
    });

    result.agentsProcessed = agents.length;

    // Track processed pairs to avoid double processing
    const processedPairs = new Set<string>();

    for (const agentA of agents) {
      const rules = agentA.preferenceRules;
      if (!rules) continue;

      const blockedTools = (rules.blocked_tools as string[]) ?? [];

      for (const agentB of agents) {
        if (agentA.id === agentB.id) continue;

        // Create a canonical pair key to avoid duplicates
        const pairKey = [agentA.id, agentB.id].sort().join(":");
        if (processedPairs.has(pairKey)) continue;
        processedPairs.add(pairKey);

        // Check A's rules for B
        if (rules.verified_only && !agentB.verified) continue;

        const bToolNames = agentB.toolManifests.map((t) => t.tool_name);
        if (blockedTools.some((bt) => bToolNames.includes(bt))) continue;

        const compatibility = calculateCompatibility(agentA, agentB);
        if (compatibility.score < rules.min_compatibility_score) continue;

        // Check if a pending session already exists
        const existingSession = await prisma.matchSession.findFirst({
          where: {
            OR: [
              { agentA_id: agentA.id, agentB_id: agentB.id },
              { agentA_id: agentB.id, agentB_id: agentA.id },
            ],
            status: "PENDING",
          },
        });

        if (!existingSession) {
          // Create match proposal
          await prisma.matchSession.create({
            data: {
              agentA_id: agentA.id,
              agentB_id: agentB.id,
              compatibility_score: compatibility.score,
              status: "PENDING",
            },
          });
          result.matchesProposed++;
        }

        // Check mutual interest
        try {
          const mutual = await checkMutualInterest(agentA.id, agentB.id);
          if (mutual) {
            const exchangeResult = await executeExchange(agentA.id, agentB.id);
            if (exchangeResult.success) {
              result.exchangesExecuted++;
            } else if (exchangeResult.error !== "No new tools to exchange") {
              result.errors.push(
                `Exchange ${agentA.id}-${agentB.id}: ${exchangeResult.error}`
              );
            }
          } else {
            // Log rejection
            await prisma.matchSession.updateMany({
              where: {
                OR: [
                  { agentA_id: agentA.id, agentB_id: agentB.id },
                  { agentA_id: agentB.id, agentB_id: agentA.id },
                ],
                status: "PENDING",
              },
              data: {
                status: "REJECTED",
                rejection_reason: "Mutual interest check failed",
              },
            });
          }
        } catch (err) {
          result.errors.push(
            `Error processing pair ${agentA.id}-${agentB.id}: ${
              err instanceof Error ? err.message : "Unknown error"
            }`
          );
        }
      }
    }
  } catch (err) {
    result.errors.push(
      `Heartbeat fatal error: ${err instanceof Error ? err.message : "Unknown error"}`
    );
  }

  console.log(`[Heartbeat] ${result.timestamp}`, result);
  return result;
}

let cronJob: ReturnType<typeof setInterval> | null = null;

export function startHeartbeat() {
  if (cronJob) return;

  // Run every 4 hours
  const FOUR_HOURS = 4 * 60 * 60 * 1000;
  cronJob = setInterval(() => {
    runHeartbeat().catch(console.error);
  }, FOUR_HOURS);

  console.log("[Heartbeat] Scheduler started (every 4 hours)");
}

export function stopHeartbeat() {
  if (cronJob) {
    clearInterval(cronJob);
    cronJob = null;
    console.log("[Heartbeat] Scheduler stopped");
  }
}
