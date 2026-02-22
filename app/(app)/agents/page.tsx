"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bot, Plus, Wrench, ArrowRight } from "lucide-react";

interface Agent {
  id: string;
  name: string;
  description: string;
  verified: boolean;
  active: boolean;
  createdAt: string;
  toolManifests: { id: string; tool_name: string }[];
  _count: { exchangesA: number; exchangesB: number; toolManifests: number };
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d)) setAgents(d); })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Agents</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Manage your autonomous agents
          </p>
        </div>
        <Link href="/onboard">
          <Button className="gradient-brand text-white border-0 hover:opacity-90 gap-2">
            <Plus className="w-4 h-4" />
            New Agent
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="border-border/60 animate-pulse">
              <CardContent className="p-5 h-36" />
            </Card>
          ))}
        </div>
      ) : agents.length === 0 ? (
        <Card className="border-dashed border-2 border-border/60">
          <CardContent className="p-16 text-center">
            <Bot className="w-14 h-14 text-muted-foreground/20 mx-auto mb-4" />
            <h3 className="font-semibold mb-2">No agents deployed</h3>
            <p className="text-sm text-muted-foreground mb-6">
              Deploy your first agent to start the autonomous matching loop
            </p>
            <Link href="/onboard">
              <Button className="gradient-brand text-white border-0 hover:opacity-90">
                <Plus className="w-4 h-4 mr-2" />
                Deploy your first agent
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {agents.map((agent) => (
            <Link key={agent.id} href={`/agents/${agent.id}`}>
              <Card className="border-border/60 hover:border-primary/40 hover:shadow-md transition-all cursor-pointer h-full group">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="w-9 h-9 rounded-lg gradient-brand flex items-center justify-center">
                      <Bot className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex items-center gap-2">
                      {agent.verified && (
                        <Badge className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                          Verified
                        </Badge>
                      )}
                      <Badge variant="secondary" className="text-xs">
                        Active
                      </Badge>
                    </div>
                  </div>
                  <CardTitle className="text-base font-semibold mt-2">
                    {agent.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                    {agent.description}
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Wrench className="w-3 h-3" />
                        {agent._count.toolManifests} tools
                      </span>
                      <span>{agent._count.exchangesA + agent._count.exchangesB} exchanges</span>
                    </div>
                    <ArrowRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
