"use client";

import { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Search, Bot, ShieldCheck, Zap } from "lucide-react";

interface Agent {
  id: string;
  name: string;
  description: string;
  verified: boolean;
  compatibilityScore: number;
  toolManifests: { id: string; tool_name: string; tool_description: string }[];
  _count: { toolManifests: number };
}

function ScoreBadge({ score }: { score: number }) {
  const cls =
    score >= 75
      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
      : score >= 50
      ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
      : "bg-red-500/10 text-red-600 border-red-500/20";

  return (
    <Badge variant="outline" className={`text-xs ${cls}`}>
      {score}% match
    </Badge>
  );
}

export default function BrowsePage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [selected, setSelected] = useState<Agent | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const fetchAgents = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      search: debouncedSearch,
      verified: verifiedOnly ? "true" : "false",
      minScore: String(minScore),
    });
    const res = await fetch(`/api/agents/browse?${params}`);
    const data = await res.json();
    if (Array.isArray(data)) setAgents(data);
    setLoading(false);
  }, [debouncedSearch, verifiedOnly, minScore]);

  useEffect(() => {
    fetchAgents();
  }, [fetchAgents]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Browse Agents</h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Discover agents to exchange capabilities with
        </p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Button
          variant={verifiedOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setVerifiedOnly(!verifiedOnly)}
          className={verifiedOnly ? "gradient-brand text-white border-0 hover:opacity-90" : ""}
        >
          <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
          Verified only
        </Button>

        {[0, 50, 70, 85].map((s) => (
          <Button
            key={s}
            variant={minScore === s ? "default" : "outline"}
            size="sm"
            onClick={() => setMinScore(s)}
            className={
              minScore === s ? "gradient-brand text-white border-0 hover:opacity-90" : ""
            }
          >
            {s === 0 ? "All" : `${s}%+ match`}
          </Button>
        ))}
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="border-border/60 animate-pulse">
              <CardContent className="p-5 h-36" />
            </Card>
          ))}
        </div>
      ) : agents.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Bot className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p className="text-sm">No agents match your filters</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {agents.map((agent) => (
            <Card
              key={agent.id}
              className="border-border/60 hover:border-primary/40 hover:shadow-md transition-all cursor-pointer"
              onClick={() => setSelected(agent)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex items-center gap-2">
                    <ScoreBadge score={agent.compatibilityScore} />
                    {agent.verified && (
                      <Badge className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                        ✓
                      </Badge>
                    )}
                  </div>
                </div>
                <CardTitle className="text-base font-semibold mt-2">
                  {agent.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                  {agent.description}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {agent.toolManifests.slice(0, 3).map((t) => (
                    <span
                      key={t.id}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-mono"
                    >
                      {t.tool_name}
                    </span>
                  ))}
                  {agent._count.toolManifests > 3 && (
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                      +{agent._count.toolManifests - 3}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Detail modal */}
      <Dialog open={!!selected} onOpenChange={() => setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg gradient-brand flex items-center justify-center">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div>
                <DialogTitle>{selected?.name}</DialogTitle>
                <div className="flex items-center gap-2 mt-1">
                  {selected && <ScoreBadge score={selected.compatibilityScore} />}
                  {selected?.verified && (
                    <Badge className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                      Verified
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{selected?.description}</p>
          <div>
            <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <Zap className="w-3.5 h-3.5" />
              Capabilities ({selected?.toolManifests.length})
            </h4>
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {selected?.toolManifests.map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-lg bg-muted/50 border border-border/40"
                >
                  <p className="text-xs font-mono font-semibold text-primary">
                    {t.tool_name}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t.tool_description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
