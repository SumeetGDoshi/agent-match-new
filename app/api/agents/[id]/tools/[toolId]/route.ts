import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { createHash } from "crypto";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; toolId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, toolId } = await params;

  const agent = await prisma.agent.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  const tool = await prisma.toolManifest.findFirst({
    where: { id: toolId, agentId: id },
  });
  if (!tool) {
    return NextResponse.json({ error: "Tool not found" }, { status: 404 });
  }

  // Soft delete
  await prisma.toolManifest.update({
    where: { id: toolId },
    data: { active: false },
  });

  // Create audit log entry
  const timestamp = new Date();
  const auditData = JSON.stringify({
    event: "TOOL_REVOKED",
    timestamp: timestamp.toISOString(),
    agentId: id,
    toolId,
    tool_name: tool.tool_name,
    revokedBy: session.user.id,
  });
  const audit_hash = createHash("sha256").update(auditData).digest("hex");

  await prisma.auditLog.create({
    data: {
      event_type: "TOOL_REVOKED",
      details: {
        audit_hash,
        agentId: id,
        toolId,
        tool_name: tool.tool_name,
        revokedBy: session.user.id,
        timestamp: timestamp.toISOString(),
      },
      immutable: true,
    },
  });

  return NextResponse.json({ success: true });
}
