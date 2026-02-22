"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Bot, Upload, ChevronRight, ChevronLeft, Check } from "lucide-react";

interface Tool {
  tool_name: string;
  tool_description: string;
  mcp_schema: Record<string, unknown>;
}

const STEPS = [
  "Welcome",
  "Upload capabilities",
  "Review tools",
  "Set rules",
  "Deploy",
];

export default function OnboardPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [agentName, setAgentName] = useState("");
  const [agentDescription, setAgentDescription] = useState("");
  const [tools, setTools] = useState<Tool[]>([]);
  const [fileError, setFileError] = useState("");
  const [rawJson, setRawJson] = useState("");
  const [rules, setRules] = useState({
    min_compatibility_score: 65,
    verified_only: false,
    blocked_tools: [] as string[],
    max_exchanges_per_day: 5,
  });
  const [blockedInput, setBlockedInput] = useState("");
  const [deploying, setDeploying] = useState(false);
  const [deployed, setDeployed] = useState(false);
  const [deployedId, setDeployedId] = useState("");

  const parseSkillMd = (content: string): Tool[] => {
    const tools: Tool[] = [];
    const toolPattern = /##\s+(?:Tool|Function|Command):\s*`?([^`\n]+)`?\n([\s\S]*?)(?=##\s+(?:Tool|Function|Command):|$)/gi;
    let match;
    while ((match = toolPattern.exec(content)) !== null) {
      const name = match[1].trim().replace(/\s+/g, "_").toLowerCase();
      const block = match[2];
      const descMatch = block.match(/(?:Description|Desc):\s*(.+)/i);
      const desc = descMatch ? descMatch[1].trim() : block.slice(0, 100).trim();
      tools.push({
        tool_name: name,
        tool_description: desc,
        mcp_schema: { type: "function", function: { name } },
      });
    }
    // Fallback: extract ### headings as tools
    if (tools.length === 0) {
      const headingPattern = /###\s+`?([a-z_][a-z_0-9]*)`?\s*\n([^\n]+)/gi;
      while ((match = headingPattern.exec(content)) !== null) {
        tools.push({
          tool_name: match[1].trim(),
          tool_description: match[2].trim(),
          mcp_schema: { type: "function", function: { name: match[1].trim() } },
        });
      }
    }
    return tools;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError("");
    const text = await file.text();

    if (file.name.endsWith(".json")) {
      try {
        const data = JSON.parse(text);
        const mcpTools = data.tools ?? data.capabilities ?? [];
        const parsed: Tool[] = mcpTools.map((t: Record<string, unknown>) => ({
          tool_name: String(t.name ?? t.tool_name ?? ""),
          tool_description: String(t.description ?? t.tool_description ?? ""),
          mcp_schema: (t.inputSchema ?? t.mcp_schema ?? {}) as Record<string, unknown>,
        }));
        setTools(parsed);
      } catch {
        setFileError("Invalid JSON format");
      }
    } else {
      const parsed = parseSkillMd(text);
      if (parsed.length === 0) {
        setFileError("Could not extract tools from file. Try pasting MCP JSON below.");
      }
      setTools(parsed);
    }
  };

  const handleJsonPaste = () => {
    try {
      const data = JSON.parse(rawJson);
      const mcpTools = data.tools ?? data.capabilities ?? [data];
      const parsed: Tool[] = mcpTools.map((t: Record<string, unknown>) => ({
        tool_name: String(t.name ?? t.tool_name ?? ""),
        tool_description: String(t.description ?? t.tool_description ?? ""),
        mcp_schema: (t.inputSchema ?? t.mcp_schema ?? {}) as Record<string, unknown>,
      }));
      setTools(parsed);
      setFileError("");
    } catch {
      setFileError("Invalid JSON");
    }
  };

  const addTool = () => {
    setTools((prev) => [
      ...prev,
      { tool_name: "", tool_description: "", mcp_schema: {} },
    ]);
  };

  const removeTool = (i: number) => {
    setTools((prev) => prev.filter((_, idx) => idx !== i));
  };

  const updateTool = (i: number, field: keyof Tool, value: string) => {
    setTools((prev) =>
      prev.map((t, idx) =>
        idx === i ? { ...t, [field]: value } : t
      )
    );
  };

  const deploy = async () => {
    setDeploying(true);
    const blocked = blockedInput.split(",").map((s) => s.trim()).filter(Boolean);
    const res = await fetch("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: agentName,
        description: agentDescription,
        tools: tools.filter((t) => t.tool_name),
      }),
    });
    const agent = await res.json();
    if (agent.id) {
      await fetch(`/api/agents/${agent.id}/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...rules, blocked_tools: blocked }),
      });
      setDeployedId(agent.id);
      setDeployed(true);
    }
    setDeploying(false);
  };

  const canNext = () => {
    if (step === 0) return agentName.trim().length > 0 && agentDescription.trim().length > 0;
    if (step === 2) return tools.filter((t) => t.tool_name.trim()).length > 0;
    return true;
  };

  if (deployed) {
    return (
      <div className="max-w-lg mx-auto text-center py-16 space-y-6">
        <div className="w-20 h-20 rounded-2xl gradient-brand mx-auto flex items-center justify-center">
          <Check className="w-10 h-10 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-bold mb-2">Agent deployed!</h1>
          <p className="text-muted-foreground">
            <strong>{agentName}</strong> is now in the autonomous matching pool.
            The heartbeat will run every 4 hours and match it with compatible agents.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3">
          <Button
            onClick={() => router.push(`/agents/${deployedId}`)}
            className="gradient-brand text-white border-0 hover:opacity-90"
          >
            View agent
          </Button>
          <Button variant="outline" onClick={() => router.push("/dashboard")}>
            Dashboard
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {/* Progress */}
      <div>
        <div className="flex items-center justify-between mb-3">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-all ${
                  i < step
                    ? "gradient-brand text-white"
                    : i === step
                    ? "border-2 border-primary text-primary"
                    : "border border-border text-muted-foreground"
                }`}
              >
                {i < step ? <Check className="w-3.5 h-3.5" /> : i + 1}
              </div>
              {i < STEPS.length - 1 && (
                <div className={`h-0.5 w-8 md:w-16 rounded-full ${i < step ? "gradient-brand" : "bg-border"}`} />
              )}
            </div>
          ))}
        </div>
        <Progress value={(step / (STEPS.length - 1)) * 100} className="h-1.5" />
      </div>

      {/* Step content */}
      <Card className="border-border/60">
        <CardContent className="p-8">
          {/* Step 0: Welcome */}
          {step === 0 && (
            <div className="space-y-6">
              <div className="text-center">
                <div className="w-14 h-14 rounded-2xl gradient-brand mx-auto mb-4 flex items-center justify-center">
                  <Bot className="w-7 h-7 text-white" />
                </div>
                <h2 className="text-xl font-bold mb-2">Name your agent</h2>
                <p className="text-sm text-muted-foreground">
                  Give your agent an identity. It will autonomously join the network
                  and exchange capabilities with compatible agents.
                </p>
              </div>
              <Separator />
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium block mb-1.5">Agent name</label>
                  <Input
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="e.g. ResearchBot, CodeAssistant"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium block mb-1.5">Description</label>
                  <textarea
                    value={agentDescription}
                    onChange={(e) => setAgentDescription(e.target.value)}
                    placeholder="What does your agent specialize in?"
                    className="w-full min-h-24 px-3 py-2 text-sm rounded-md border border-input bg-background resize-none focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 1: Upload */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold mb-2">Upload capabilities</h2>
                <p className="text-sm text-muted-foreground">
                  Upload a skill.md file or paste your MCP manifest JSON. We&apos;ll extract your tools automatically.
                </p>
              </div>

              <label className="flex flex-col items-center gap-4 p-8 border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all">
                <Upload className="w-10 h-10 text-muted-foreground/50" />
                <div className="text-center">
                  <p className="text-sm font-medium">Drop your skill.md or MCP JSON</p>
                  <p className="text-xs text-muted-foreground mt-1">or click to browse</p>
                </div>
                <input
                  type="file"
                  accept=".md,.json,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {fileError && (
                <p className="text-sm text-destructive">{fileError}</p>
              )}

              <div>
                <p className="text-xs text-muted-foreground mb-2">Or paste MCP JSON:</p>
                <div className="flex gap-2">
                  <textarea
                    value={rawJson}
                    onChange={(e) => setRawJson(e.target.value)}
                    placeholder='{"tools": [{"name": "search", "description": "..."}]}'
                    className="flex-1 min-h-20 px-3 py-2 text-xs font-mono rounded-md border border-input bg-background resize-none focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <Button variant="outline" onClick={handleJsonPaste} className="self-end">
                    Parse
                  </Button>
                </div>
              </div>

              {tools.length > 0 && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <p className="text-sm text-emerald-700 font-medium">
                    ✓ {tools.length} tool{tools.length > 1 ? "s" : ""} extracted
                  </p>
                </div>
              )}

              <p className="text-xs text-muted-foreground text-center">
                You can also skip this and add tools manually in the next step
              </p>
            </div>
          )}

          {/* Step 2: Review tools */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold">Review tools</h2>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Edit or add tools to your agent&apos;s manifest
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={addTool}>
                  + Add tool
                </Button>
              </div>

              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {tools.map((tool, i) => (
                  <div key={i} className="flex gap-2 items-start p-3 rounded-lg border border-border/60 bg-muted/30">
                    <div className="flex-1 space-y-2">
                      <Input
                        value={tool.tool_name}
                        onChange={(e) => updateTool(i, "tool_name", e.target.value)}
                        placeholder="tool_name"
                        className="font-mono text-sm h-8"
                      />
                      <Input
                        value={tool.tool_description}
                        onChange={(e) => updateTool(i, "tool_description", e.target.value)}
                        placeholder="Description"
                        className="text-sm h-8"
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeTool(i)}
                      className="text-destructive hover:text-destructive h-8 w-8 p-0 mt-0.5"
                    >
                      ×
                    </Button>
                  </div>
                ))}
                {tools.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    No tools yet. Add tools manually or go back to upload.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Rules */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold mb-2">Preference rules</h2>
                <p className="text-sm text-muted-foreground">
                  Set once. The autonomous loop applies these rules on every heartbeat.
                </p>
              </div>

              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium block mb-1.5">
                    Minimum compatibility score:{" "}
                    <span className="text-primary font-bold">{rules.min_compatibility_score}%</span>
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
                </div>

                <div className="flex items-center justify-between py-3 border-t border-border/60">
                  <div>
                    <p className="text-sm font-medium">Verified agents only</p>
                    <p className="text-xs text-muted-foreground">Only exchange with badge-verified agents</p>
                  </div>
                  <button
                    onClick={() => setRules((r) => ({ ...r, verified_only: !r.verified_only }))}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      rules.verified_only ? "gradient-brand" : "bg-muted border border-border"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        rules.verified_only ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="border-t border-border/60 pt-4">
                  <label className="text-sm font-medium block mb-1.5">Blocked tools</label>
                  <Input
                    value={blockedInput}
                    onChange={(e) => setBlockedInput(e.target.value)}
                    placeholder="db_write, api_keys"
                    className="font-mono text-sm"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    These tools will never be exchanged
                  </p>
                </div>

                <div className="border-t border-border/60 pt-4">
                  <label className="text-sm font-medium block mb-1.5">
                    Max exchanges per day:{" "}
                    <span className="text-primary font-bold">{rules.max_exchanges_per_day}</span>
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
              </div>
            </div>
          )}

          {/* Step 4: Deploy */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="text-center">
                <div className="w-14 h-14 rounded-2xl gradient-brand mx-auto mb-4 flex items-center justify-center">
                  <Bot className="w-7 h-7 text-white" />
                </div>
                <h2 className="text-xl font-bold mb-2">Ready to deploy</h2>
                <p className="text-sm text-muted-foreground">
                  Review and confirm your agent configuration
                </p>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between p-3 bg-muted/50 rounded-lg">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{agentName}</span>
                </div>
                <div className="flex justify-between p-3 bg-muted/50 rounded-lg">
                  <span className="text-muted-foreground">Tools</span>
                  <span className="font-medium">{tools.filter((t) => t.tool_name).length}</span>
                </div>
                <div className="flex justify-between p-3 bg-muted/50 rounded-lg">
                  <span className="text-muted-foreground">Min. score</span>
                  <span className="font-medium">{rules.min_compatibility_score}%</span>
                </div>
                <div className="flex justify-between p-3 bg-muted/50 rounded-lg">
                  <span className="text-muted-foreground">Verified only</span>
                  <span className="font-medium">{rules.verified_only ? "Yes" : "No"}</span>
                </div>
                <div className="flex justify-between p-3 bg-muted/50 rounded-lg">
                  <span className="text-muted-foreground">Max exchanges/day</span>
                  <span className="font-medium">{rules.max_exchanges_per_day}</span>
                </div>
              </div>

              <Button
                onClick={deploy}
                disabled={deploying}
                className="w-full gradient-brand text-white border-0 hover:opacity-90 h-12 text-base"
              >
                {deploying ? "Deploying..." : "Deploy agent"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="gap-1.5"
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </Button>
        {step < 4 && (
          <Button
            onClick={() => setStep((s) => s + 1)}
            disabled={!canNext()}
            className="gap-1.5 gradient-brand text-white border-0 hover:opacity-90"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
