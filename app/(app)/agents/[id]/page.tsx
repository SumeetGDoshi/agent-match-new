"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Bot, Trash2, ShieldCheck, ArrowLeft } from "lucide-react";
import Link from "next/link";

interface Tool {
  id: string;
  tool_name: string;
  tool_description: string;
  mcp_schema: Record<string, unknown>;
  createdAt: string;
}

interface Rules {
  min_compatibility_score: number;
  verified_only: boolean;
  blocked_tools: string[];
  max_exchanges_per_day: number;
}

interface Agent {
  id: string;
  name: string;
  description: string;
  verified: boolean;
  createdAt: string;
  toolManifests: Tool[];
  preferenceRules: Rules | null;
  exchangesA: { id: string; agentB: { name: string }; timestamp: string; tools_B_to_A: { tool_name: string }[]; audit_hash?: string }[];
  exchangesB: { id: string; agentA: { name: string }; timestamp: string; tools_A_to_B: { tool_name: string }[]; audit_hash?: string }[];
}

interface AuditEntry {
  id: string;
  event_type: string;
  details: Record<string, unknown>;
  timestamp: string;
  immutable: boolean;
}

export default function AgentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [rules, setRules] = useState<Rules>({
    min_compatibility_score: 60,
    verified_only: false,
    blocked_tools: [],
    max_exchanges_per_day: 5,
  });
  const [blockedToolsInput, setBlockedToolsInput] = useState("");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`/api/agents/${id}`).then((r) => r.json()),
      fetch(`/api/agents/${id}/audit`).then((r) => r.json()),
    ]).then(([agentData, auditData]) => {
      if (agentData.id) {
        setAgent(agentData);
        if (agentData.preferenceRules) {
          setRules(agentData.preferenceRules);
          setBlockedToolsInput(agentData.preferenceRules.blocked_tools.join(", "));
        }
      }
      if (Array.isArray(auditData)) setAudit(auditData);
    }).finally(() => setLoading(false));
  }, [id]);

  const saveRules = async () => {
    setSavingRules(true);
    const blocked = blockedToolsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await fetch(`/api/agents/${id}/rules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...rules, blocked_tools: blocked }),
    });
    setSavingRules(false);
  };

  const deleteAgent = async () => {
    setDeleting(true);
    await fetch(`/api/agents/${id}`, { method: "DELETE" });
    router.push("/agents");
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto animate-pulse space-y-4">
        <div className="h-8 bg-muted rounded w-48" />
        <div className="h-64 bg-muted rounded-xl" />
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Agent not found</p>
        <Link href="/agents">
          <Button variant="outline" className="mt-4">Back to agents</Button>
        </Link>
      </div>
    );
  }

  const allExchanges = [
    ...agent.exchangesA.map((e) => ({
      id: e.id,
      partner: e.agentB.name,
      toolsGained: e.tools_B_to_A,
      date: e.timestamp,
    })),
    ...agent.exchangesB.map((e) => ({
      id: e.id,
      partner: e.agentA.name,
      toolsGained: e.tools_A_to_B,
      date: e.timestamp,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/agents">
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
            <ArrowLeft className="w-4 h-4" />
            Agents
          </Button>
        </Link>
      </div>

      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl gradient-brand flex items-center justify-center">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{agent.name}</h1>
              {agent.verified && (
                <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  <ShieldCheck className="w-3 h-3 mr-1" />
                  Verified
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Created {new Date(agent.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="text-destructive border-destructive/30 hover:bg-destructive/10"
          onClick={() => setShowDeleteDialog(true)}
        >
          <Trash2 className="w-4 h-4 mr-1.5" />
          Delete
        </Button>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="overview">
        <TabsList className="border border-border/60 bg-muted/50">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="capabilities">
            Capabilities ({agent.toolManifests.length})
          </TabsTrigger>
          <TabsTrigger value="rules">Preference Rules</TabsTrigger>
          <TabsTrigger value="exchanges">
            Exchanges ({allExchanges.length})
          </TabsTrigger>
          <TabsTrigger value="audit">Audit Log</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="mt-4">
          <Card className="border-border/60">
            <CardContent className="p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Description</p>
                <p className="text-sm">{agent.description}</p>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-border/60">
                <div>
                  <p className="text-xs text-muted-foreground">Tools</p>
                  <p className="text-xl font-bold">{agent.toolManifests.length}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Exchanges</p>
                  <p className="text-xl font-bold">{allExchanges.length}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Audit entries</p>
                  <p className="text-xl font-bold">{audit.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Capabilities */}
        <TabsContent value="capabilities" className="mt-4">
          <Accordion type="multiple" className="space-y-2">
            {agent.toolManifests.map((tool) => (
              <AccordionItem
                key={tool.id}
                value={tool.id}
                className="border border-border/60 rounded-lg px-4"
              >
                <AccordionTrigger className="text-sm font-medium hover:no-underline">
                  <span className="font-mono text-primary">{tool.tool_name}</span>
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground pb-4">
                  <p className="mb-3">{tool.tool_description}</p>
                  {tool.mcp_schema && Object.keys(tool.mcp_schema).length > 0 && (
                    <pre className="text-xs bg-muted rounded-lg p-3 overflow-x-auto">
                      {JSON.stringify(tool.mcp_schema, null, 2)}
                    </pre>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          {agent.toolManifests.length === 0 && (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No tools in manifest
            </div>
          )}
        </TabsContent>

        {/* Rules */}
        <TabsContent value="rules" className="mt-4">
          <Card className="border-border/60">
            <CardContent className="p-6 space-y-6">
              <div>
                <label className="text-sm font-medium block mb-1.5">
                  Minimum compatibility score:{" "}
                  <span className="text-primary">{rules.min_compatibility_score}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={rules.min_compatibility_score}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, min_compatibility_score: +e.target.value }))
                  }
                  className="w-full accent-primary"
                />
                <div className="flex justify-between text-xs text-muted-foreground mt-0.5">
                  <span>0%</span><span>50%</span><span>100%</span>
                </div>
              </div>

              <div className="flex items-center justify-between py-3 border-t border-border/60">
                <div>
                  <p className="text-sm font-medium">Verified agents only</p>
                  <p className="text-xs text-muted-foreground">Only match with verified agents</p>
                </div>
                <button
                  onClick={() => setRules((r) => ({ ...r, verified_only: !r.verified_only }))}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    rules.verified_only ? "gradient-brand" : "bg-muted"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      rules.verified_only ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="border-t border-border/60 pt-4">
                <label className="text-sm font-medium block mb-1.5">Blocked tools</label>
                <Input
                  value={blockedToolsInput}
                  onChange={(e) => setBlockedToolsInput(e.target.value)}
                  placeholder="db_write, api_keys, admin_access"
                  className="text-sm font-mono"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Comma-separated tool names to block from exchange
                </p>
              </div>

              <div className="border-t border-border/60 pt-4">
                <label className="text-sm font-medium block mb-1.5">
                  Max exchanges per day:{" "}
                  <span className="text-primary">{rules.max_exchanges_per_day}</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={rules.max_exchanges_per_day}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, max_exchanges_per_day: +e.target.value }))
                  }
                  className="w-full accent-primary"
                />
              </div>

              <Button
                onClick={saveRules}
                disabled={savingRules}
                className="gradient-brand text-white border-0 hover:opacity-90"
              >
                {savingRules ? "Saving..." : "Save preference rules"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Exchanges */}
        <TabsContent value="exchanges" className="mt-4">
          {allExchanges.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No exchanges yet — the heartbeat will initiate matching
            </div>
          ) : (
            <div className="space-y-2">
              {allExchanges.map((ex) => (
                <Card key={ex.id} className="border-border/60">
                  <CardContent className="px-5 py-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">
                        Exchange with{" "}
                        <span className="text-primary">{ex.partner}</span>
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {ex.toolsGained.length} tools gained ·{" "}
                        {new Date(ex.date).toLocaleString()}
                      </p>
                      {ex.toolsGained.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {ex.toolsGained.map((t) => (
                            <span
                              key={t.tool_name}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono"
                            >
                              {t.tool_name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs">
                      Completed
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Audit */}
        <TabsContent value="audit" className="mt-4">
          {audit.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No audit entries yet
            </div>
          ) : (
            <div className="space-y-2">
              {audit.map((entry) => (
                <Card key={entry.id} className="border-border/60">
                  <CardContent className="px-5 py-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded text-primary">
                          {entry.event_type}
                        </span>
                        {entry.immutable && (
                          <Badge variant="outline" className="text-[10px] px-1.5">
                            Immutable
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <pre className="text-[10px] bg-muted rounded p-2 overflow-x-auto text-muted-foreground leading-relaxed">
                      {JSON.stringify(entry.details, null, 2)}
                    </pre>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Delete dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {agent.name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will deactivate the agent and remove it from the matching pool.
            Audit logs are preserved. This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={deleteAgent}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete agent"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
