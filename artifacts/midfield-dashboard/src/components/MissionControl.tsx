import React, { useState, useEffect } from "react";
import { 
  Sparkles, 
  Zap, 
  AlertTriangle, 
  Copy,
  Activity
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { 
  useRunStorm, 
  useRunScenario, 
  useUpdateConfig,
  Telemetry,
  PipelineConfig
} from "@workspace/api-client-react";

interface MissionControlProps {
  telemetry?: Telemetry;
}

export function MissionControl({ telemetry }: MissionControlProps) {
  const { toast } = useToast();
  const runScenario = useRunScenario();
  const runStorm = useRunStorm();
  const updateConfig = useUpdateConfig();

  // Storm state
  const [stormCount, setStormCount] = useState(200);
  const [stormRate, setStormRate] = useState(50);
  const [stormDupRate, setStormDupRate] = useState(5);
  const [stormUnknownRate, setStormUnknownRate] = useState(5);

  // Config state (local for snappy sliders)
  const [config, setConfig] = useState<PipelineConfig | null>(null);

  useEffect(() => {
    if (telemetry?.config && !config) {
      setConfig(telemetry.config);
    }
  }, [telemetry?.config, config]);

  const handleRunScenario = async (name: 'happy_path' | 'cache_stampede' | 'api_outage' | 'duplicate_storm') => {
    try {
      await runScenario.mutateAsync({ data: { name } });
      toast({
        title: "Scenario Started",
        description: `Triggered ${name.replace('_', ' ')} scenario.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to start scenario.",
      });
    }
  };

  const handleUnleashStorm = async () => {
    try {
      await runStorm.mutateAsync({
        data: {
          count: stormCount,
          ratePerSec: stormRate,
          duplicateRate: stormDupRate / 100,
          unknownUserRate: stormUnknownRate / 100,
        }
      });
      toast({
        title: "Storm Unleashed",
        description: `Sending ${stormCount} events at ${stormRate} ev/s.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to unleash storm.",
      });
    }
  };

  const handleUpdateConfig = (updates: Partial<PipelineConfig>) => {
    if (!config) return;
    const newConfig = { ...config, ...updates };
    setConfig(newConfig);
    updateConfig.mutate({ data: newConfig });
  };

  const scenarios = [
    { id: 'happy_path', title: 'Happy Path', desc: '60 events, no failures, calm baseline', icon: Sparkles },
    { id: 'cache_stampede', title: 'Cache Stampede', desc: 'Same users, 5s TTL, watch hit ratio swing', icon: Zap },
    { id: 'api_outage', title: 'API Outage', desc: '85% upstream failures, then auto-recovers', icon: AlertTriangle },
    { id: 'duplicate_storm', title: 'Duplicate Storm', desc: '60% duplicate rate, idempotency in action', icon: Copy },
  ] as const;

  return (
    <Card className="relative bg-card/30 border-border/50 p-6 overflow-hidden backdrop-blur-md">
      {telemetry?.scenario && (
        <Badge className="absolute top-4 right-4 bg-cyan-500/10 text-cyan-400 border-cyan-500/50 shadow-[0_0_10px_rgba(34,211,238,0.2)] animate-pulse">
          ACTIVE: {telemetry.scenario}
        </Badge>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Column A: Scenarios */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" /> Demo Scenarios
            </h3>
            <p className="text-[10px] text-muted-foreground/70 font-mono uppercase">One-click curated stories that exercise specific failure modes</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {scenarios.map((s) => (
              <Button
                key={s.id}
                variant="outline"
                className="h-auto flex flex-col items-start p-4 bg-white/5 border-white/10 hover:bg-white/10 hover:border-cyan-500/50 transition-all text-left"
                onClick={() => handleRunScenario(s.id)}
              >
                <s.icon className="w-5 h-5 mb-2 text-cyan-400" />
                <span className="font-bold text-sm">{s.title}</span>
                <span className="text-[10px] text-muted-foreground leading-tight mt-1">{s.desc}</span>
              </Button>
            ))}
          </div>
        </div>

        {/* Column B: Storm Generator */}
        <div className="space-y-6">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Storm Generator</h3>
            <p className="text-[10px] text-muted-foreground/70 font-mono uppercase">Flood the pipeline with synthetic events to demonstrate scale</p>
          </div>
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">Event Count</span>
                <span className="text-cyan-400">{stormCount}</span>
              </div>
              <Slider 
                value={[stormCount]} 
                min={10} max={2000} step={10} 
                onValueChange={([v]) => setStormCount(v)} 
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">Rate / Sec</span>
                <span className="text-cyan-400">{stormRate}</span>
              </div>
              <Slider 
                value={[stormRate]} 
                min={5} max={500} step={5} 
                onValueChange={([v]) => setStormRate(v)} 
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">Duplicate Rate</span>
                <span className="text-cyan-400">{stormDupRate}%</span>
              </div>
              <Slider 
                value={[stormDupRate]} 
                min={0} max={50} step={1} 
                onValueChange={([v]) => setStormDupRate(v)} 
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">Unknown User Rate</span>
                <span className="text-cyan-400">{stormUnknownRate}%</span>
              </div>
              <Slider 
                value={[stormUnknownRate]} 
                min={0} max={30} step={1} 
                onValueChange={([v]) => setStormUnknownRate(v)} 
              />
            </div>
            <Button 
              className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold uppercase tracking-widest text-xs"
              onClick={handleUnleashStorm}
            >
              Unleash Storm
            </Button>
          </div>
        </div>

        {/* Column C: Failure Injection */}
        <div className="space-y-6">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Failure Injection & Tuning</h3>
            <p className="text-[10px] text-muted-foreground/70 font-mono uppercase">Live knobs that mutate pipeline behavior in real time</p>
          </div>
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">API Failure Rate</span>
                <span className="text-red-400">{Math.round((config?.apiFailureRate || 0) * 100)}%</span>
              </div>
              <Slider 
                value={[(config?.apiFailureRate || 0) * 100]} 
                min={0} max={100} step={1}
                onValueChange={([v]) => setConfig(prev => prev ? { ...prev, apiFailureRate: v / 100 } : null)}
                onValueCommit={([v]) => handleUpdateConfig({ apiFailureRate: v / 100 })}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">API Extra Latency</span>
                <span className="text-amber-400">{config?.apiExtraLatencyMs || 0} ms</span>
              </div>
              <Slider 
                value={[config?.apiExtraLatencyMs || 0]} 
                min={0} max={2000} step={50}
                onValueChange={([v]) => setConfig(prev => prev ? { ...prev, apiExtraLatencyMs: v } : null)}
                onValueCommit={([v]) => handleUpdateConfig({ apiExtraLatencyMs: v })}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">Per-Event Delay</span>
                <span className="text-amber-400">{config?.perEventProcessingDelayMs || 0} ms</span>
              </div>
              <Slider 
                value={[config?.perEventProcessingDelayMs || 0]} 
                min={0} max={500} step={10}
                onValueChange={([v]) => setConfig(prev => prev ? { ...prev, perEventProcessingDelayMs: v } : null)}
                onValueCommit={([v]) => handleUpdateConfig({ perEventProcessingDelayMs: v })}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">API Max Retries</span>
                <span className="text-cyan-400">{config?.apiMaxRetries || 0}</span>
              </div>
              <Slider 
                value={[config?.apiMaxRetries || 1]} 
                min={1} max={6} step={1}
                onValueChange={([v]) => setConfig(prev => prev ? { ...prev, apiMaxRetries: v } : null)}
                onValueCommit={([v]) => handleUpdateConfig({ apiMaxRetries: v })}
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">User Cache TTL</span>
                <span className="text-emerald-400">{Math.round((config?.userCacheTtlMs || 0) / 1000)}s</span>
              </div>
              <Slider 
                value={[(config?.userCacheTtlMs || 1000) / 1000]} 
                min={1} max={300} step={1}
                onValueChange={([v]) => setConfig(prev => prev ? { ...prev, userCacheTtlMs: v * 1000 } : null)}
                onValueCommit={([v]) => handleUpdateConfig({ userCacheTtlMs: v * 1000 })}
              />
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
