import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const agent = await prisma.agent.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  // Get all exchanges for this agent
  const exchanges = await prisma.capabilityExchange.findMany({
    where: {
      OR: [{ agentA_id: id }, { agentB_id: id }],
    },
    select: { id: true },
  });

  const exchangeIds = exchanges.map((e) => e.id);

  const auditLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { exchange_id: { in: exchangeIds } },
        { exchange_id: null, details: { path: ["agentA_id"], equals: id } },
        { exchange_id: null, details: { path: ["agentB_id"], equals: id } },
      ],
    },
    orderBy: { timestamp: "desc" },
    include: {
      exchange: {
        select: {
          agentA: { select: { name: true } },
          agentB: { select: { name: true } },
        },
      },
    },
  });

  return NextResponse.json(auditLogs);
}
