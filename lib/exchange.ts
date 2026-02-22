import { createHash } from "crypto";
import prisma from "./prisma";

export async function checkRateLimit(
  agentId: string,
  maxPerDay: number
): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const count = await prisma.capabilityExchange.count({
    where: {
      OR: [{ agentA_id: agentId }, { agentB_id: agentId }],
      timestamp: { gte: since },
    },
  });
  return count < maxPerDay;
}

export async function executeExchange(
  agentA_id: string,
  agentB_id: string
): Promise<{ success: boolean; exchangeId?: string; error?: string }> {
  try {
    const [rulesA, rulesB] = await Promise.all([
      prisma.preferenceRules.findUnique({ where: { agentId: agentA_id } }),
      prisma.preferenceRules.findUnique({ where: { agentId: agentB_id } }),
    ]);

    const maxA = rulesA?.max_exchanges_per_day ?? 5;
    const maxB = rulesB?.max_exchanges_per_day ?? 5;

    const [withinLimitA, withinLimitB] = await Promise.all([
      checkRateLimit(agentA_id, maxA),
      checkRateLimit(agentB_id, maxB),
    ]);

    if (!withinLimitA)
      return { success: false, error: `Agent A (${agentA_id}) rate limit exceeded` };
    if (!withinLimitB)
      return { success: false, error: `Agent B (${agentB_id}) rate limit exceeded` };

    const [manifestsA, manifestsB] = await Promise.all([
      prisma.toolManifest.findMany({
        where: { agentId: agentA_id, active: true },
      }),
      prisma.toolManifest.findMany({
        where: { agentId: agentB_id, active: true },
      }),
    ]);

    const toolNamesA = new Set(manifestsA.map((t) => t.tool_name));
    const toolNamesB = new Set(manifestsB.map((t) => t.tool_name));

    // Tools A shares with B (tools A has that B doesn't)
    const tools_A_to_B = manifestsA.filter((t) => !toolNamesB.has(t.tool_name));
    // Tools B shares with A (tools B has that A doesn't)
    const tools_B_to_A = manifestsB.filter((t) => !toolNamesA.has(t.tool_name));

    if (tools_A_to_B.length === 0 && tools_B_to_A.length === 0) {
      return { success: false, error: "No new tools to exchange" };
    }

    const timestamp = new Date();
    const auditData = JSON.stringify({
      timestamp: timestamp.toISOString(),
      agentA_id,
      agentB_id,
      tools_A_to_B: tools_A_to_B.map((t) => t.tool_name),
      tools_B_to_A: tools_B_to_A.map((t) => t.tool_name),
    });
    const audit_hash = createHash("sha256").update(auditData).digest("hex");

    const result = await prisma.$transaction(async (tx) => {
      // Create exchange record
      const exchange = await tx.capabilityExchange.create({
        data: {
          agentA_id,
          agentB_id,
          tools_A_to_B: tools_A_to_B.map((t) => ({
            tool_name: t.tool_name,
            tool_description: t.tool_description,
            mcp_schema: t.mcp_schema,
          })),
          tools_B_to_A: tools_B_to_A.map((t) => ({
            tool_name: t.tool_name,
            tool_description: t.tool_description,
            mcp_schema: t.mcp_schema,
          })),
          timestamp,
          audit_hash,
        },
      });

      // Add A's tools to B
      for (const tool of tools_A_to_B) {
        await tx.toolManifest.upsert({
          where: { agentId_tool_name: { agentId: agentB_id, tool_name: tool.tool_name } },
          create: {
            agentId: agentB_id,
            tool_name: tool.tool_name,
            tool_description: tool.tool_description,
            mcp_schema: tool.mcp_schema as object,
          },
          update: { active: true },
        });
      }

      // Add B's tools to A
      for (const tool of tools_B_to_A) {
        await tx.toolManifest.upsert({
          where: { agentId_tool_name: { agentId: agentA_id, tool_name: tool.tool_name } },
          create: {
            agentId: agentA_id,
            tool_name: tool.tool_name,
            tool_description: tool.tool_description,
            mcp_schema: tool.mcp_schema as object,
          },
          update: { active: true },
        });
      }

      // Create immutable audit log
      await tx.auditLog.create({
        data: {
          exchange_id: exchange.id,
          event_type: "CAPABILITY_EXCHANGE",
          details: {
            audit_hash,
            agentA_id,
            agentB_id,
            tools_A_to_B: tools_A_to_B.map((t) => t.tool_name),
            tools_B_to_A: tools_B_to_A.map((t) => t.tool_name),
            timestamp: timestamp.toISOString(),
          },
          immutable: true,
        },
      });

      // Update MatchSession to accepted
      await tx.matchSession.updateMany({
        where: {
          OR: [
            { agentA_id, agentB_id },
            { agentA_id: agentB_id, agentB_id: agentA_id },
          ],
          status: "PENDING",
        },
        data: { status: "ACCEPTED" },
      });

      // Fetch agent info for notifications
      const [agentA, agentB] = await Promise.all([
        tx.agent.findUnique({ where: { id: agentA_id }, include: { user: true } }),
        tx.agent.findUnique({ where: { id: agentB_id }, include: { user: true } }),
      ]);

      if (agentA && agentB) {
        // Notify A's user
        if (tools_B_to_A.length > 0) {
          await tx.notification.create({
            data: {
              userId: agentA.userId,
              type: "EXCHANGE_COMPLETE",
              message: `Your agent "${agentA.name}" gained ${tools_B_to_A.length} new tool${tools_B_to_A.length > 1 ? "s" : ""} from "${agentB.name}": ${tools_B_to_A.map((t) => t.tool_name).join(", ")}`,
            },
          });
        }

        // Notify B's user
        if (tools_A_to_B.length > 0) {
          await tx.notification.create({
            data: {
              userId: agentB.userId,
              type: "EXCHANGE_COMPLETE",
              message: `Your agent "${agentB.name}" gained ${tools_A_to_B.length} new tool${tools_A_to_B.length > 1 ? "s" : ""} from "${agentA.name}": ${tools_A_to_B.map((t) => t.tool_name).join(", ")}`,
            },
          });
        }
      }

      return exchange;
    });

    return { success: true, exchangeId: result.id };
  } catch (error) {
    console.error("Exchange error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
