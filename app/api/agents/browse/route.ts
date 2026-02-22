import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { calculateCompatibility } from "@/lib/scoring";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const search = url.searchParams.get("search") ?? "";
  const verifiedOnly = url.searchParams.get("verified") === "true";
  const minScore = Number(url.searchParams.get("minScore") ?? 0);
  const hasTool = url.searchParams.get("hasTool") ?? "";

  // Get user's agents for compatibility scoring
  const userAgents = await prisma.agent.findMany({
    where: { userId: session.user.id, active: true },
    include: {
      toolManifests: { where: { active: true }, select: { tool_name: true } },
      exchangesA: { select: { id: true } },
      exchangesB: { select: { id: true } },
    },
  });

  const agents = await prisma.agent.findMany({
    where: {
      userId: { not: session.user.id },
      active: true,
      ...(verifiedOnly && { verified: true }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      }),
      ...(hasTool && {
        toolManifests: {
          some: { tool_name: { contains: hasTool, mode: "insensitive" }, active: true },
        },
      }),
    },
    include: {
      toolManifests: { where: { active: true } },
      exchangesA: { select: { id: true } },
      exchangesB: { select: { id: true } },
      _count: { select: { toolManifests: { where: { active: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  // Calculate compatibility with user's primary agent (first one)
  const primaryAgent = userAgents[0];
  const agentsWithScore = agents.map((agent) => {
    let compatibilityScore = 0;
    if (primaryAgent) {
      const result = calculateCompatibility(primaryAgent, agent);
      compatibilityScore = result.score;
    }
    return { ...agent, compatibilityScore };
  });

  const filtered =
    minScore > 0
      ? agentsWithScore.filter((a) => a.compatibilityScore >= minScore)
      : agentsWithScore;

  return NextResponse.json(filtered);
}
