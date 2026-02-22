import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { runHeartbeat } from "@/lib/heartbeat";

export async function POST(req: Request) {
  // Allow internal cron calls with a secret header
  const cronSecret = req.headers.get("x-cron-secret");
  const session = await auth();

  if (!session?.user?.id && cronSecret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runHeartbeat();
  return NextResponse.json(result);
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    status: "Heartbeat scheduler active",
    interval: "4 hours",
    message: "POST to this endpoint to trigger manually",
  });
}
