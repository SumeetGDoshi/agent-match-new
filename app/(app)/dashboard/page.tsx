import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bot, ArrowRight, Plus, Zap, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const userId = session.user.id;

  const [agents, recentExchanges, unreadNotifs] = await Promise.all([
    prisma.agent.findMany({
      where: { userId, active: true },
      include: {
        toolManifests: { where: { active: true } },
        _count: { select: { exchangesA: true, exchangesB: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.capabilityExchange.findMany({
      where: {
        OR: [
          { agentA: { userId } },
          { agentB: { userId } },
        ],
      },
      include: {
        agentA: { select: { name: true, userId: true } },
        agentB: { select: { name: true, userId: true } },
      },
      orderBy: { timestamp: "desc" },
      take: 5,
    }),
    prisma.notification.count({
      where: { userId, read: false },
    }),
  ]);

  const totalTools = agents.reduce((sum, a) => sum + a.toolManifests.length, 0);
  const totalExchanges = agents.reduce(
    (sum, a) => sum + a._count.exchangesA + a._count.exchangesB,
    0
  );

  // Tools gained this week
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const toolsThisWeek = await prisma.toolManifest.count({
    where: {
      agent: { userId },
      createdAt: { gte: weekAgo },
    },
  });

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Your autonomous agent network
          </p>
        </div>
        <Link href="/onboard">
          <Button className="gradient-brand text-white border-0 hover:opacity-90 gap-2">
            <Plus className="w-4 h-4" />
            New Agent
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Active Agents", value: agents.length, icon: Bot },
          { label: "Total Exchanges", value: totalExchanges, icon: Zap },
          { label: "Tools in Network", value: totalTools, icon: ShieldCheck },
          { label: "Tools Gained (7d)", value: toolsThisWeek, icon: ArrowRight },
        ].map((stat) => (
          <Card key={stat.label} className="border-border/60">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <stat.icon className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stat.value}</p>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Agents grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-base">Your Agents</h2>
          <Link href="/agents" className="text-sm text-primary hover:underline">
            View all
          </Link>
        </div>

        {agents.length === 0 ? (
          <Card className="border-dashed border-2 border-border/60">
            <CardContent className="p-12 text-center">
              <Bot className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="font-semibold mb-2">No agents yet</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Deploy your first agent to start autonomous capability exchange
              </p>
              <Link href="/onboard">
                <Button className="gradient-brand text-white border-0 hover:opacity-90">
                  <Plus className="w-4 h-4 mr-2" />
                  Deploy agent
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {agents.map((agent) => (
              <Link key={agent.id} href={`/agents/${agent.id}`}>
                <Card className="border-border/60 hover:border-primary/40 hover:shadow-md transition-all cursor-pointer h-full">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="w-9 h-9 rounded-lg gradient-brand flex items-center justify-center">
                        <Bot className="w-4 h-4 text-white" />
                      </div>
                      {agent.verified && (
                        <Badge className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                          Verified
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base font-semibold mt-2">
                      {agent.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                      {agent.description}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{agent.toolManifests.length} tools</span>
                      <span>·</span>
                      <span>
                        {agent._count.exchangesA + agent._count.exchangesB} exchanges
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent exchanges */}
      {recentExchanges.length > 0 && (
        <div>
          <h2 className="font-semibold text-base mb-4">Recent Exchanges</h2>
          <Card className="border-border/60">
            <div className="divide-y divide-border/60">
              {recentExchanges.map((ex) => {
                const isA = ex.agentA.userId === userId;
                const myAgent = isA ? ex.agentA : ex.agentB;
                const partnerAgent = isA ? ex.agentB : ex.agentA;
                const toolsGained = isA
                  ? (ex.tools_B_to_A as { tool_name: string }[])
                  : (ex.tools_A_to_B as { tool_name: string }[]);

                return (
                  <div
                    key={ex.id}
                    className="px-5 py-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {myAgent.name}{" "}
                        <span className="text-muted-foreground font-normal">
                          ↔ {partnerAgent.name}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {toolsGained.length} tools gained ·{" "}
                        {new Date(ex.timestamp).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge
                      variant="secondary"
                      className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                    >
                      Completed
                    </Badge>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Heartbeat status */}
      <div>
        <h2 className="font-semibold text-base mb-4">Heartbeat Status</h2>
        <Card className="border-border/60">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <div>
                  <p className="text-sm font-medium">Scheduler active</p>
                  <p className="text-xs text-muted-foreground">
                    Runs every 4 hours · Fully autonomous
                  </p>
                </div>
              </div>
              <form action="/api/cron/heartbeat" method="POST">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  formAction="/api/cron/heartbeat"
                >
                  <Zap className="w-3 h-3 mr-1.5" />
                  Trigger now
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
