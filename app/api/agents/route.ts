import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { z } from "zod";

const createAgentSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().min(1).max(1000),
  tools: z
    .array(
      z.object({
        tool_name: z.string().min(1),
        tool_description: z.string().min(1),
        mcp_schema: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .optional()
    .default([]),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agents = await prisma.agent.findMany({
    where: { userId: session.user.id, active: true },
    include: {
      toolManifests: { where: { active: true } },
      preferenceRules: true,
      _count: {
        select: {
          exchangesA: true,
          exchangesB: true,
          toolManifests: { where: { active: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(agents);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = createAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { name, description, tools } = parsed.data;

  const agent = await prisma.agent.create({
    data: {
      userId: session.user.id,
      name,
      description,
      toolManifests: {
        create: tools.map((t) => ({
          tool_name: t.tool_name,
          tool_description: t.tool_description,
          mcp_schema: (t.mcp_schema ?? {}) as object,
        })),
      },
      preferenceRules: {
        create: {
          min_compatibility_score: 60,
          verified_only: false,
          blocked_tools: [],
          max_exchanges_per_day: 5,
        },
      },
    },
    include: {
      toolManifests: true,
      preferenceRules: true,
    },
  });

  return NextResponse.json(agent, { status: 201 });
}
