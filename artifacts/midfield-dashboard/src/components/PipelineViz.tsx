import { useEffect, useRef, useState } from "react";
import { Telemetry, RecentEvent } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";

interface PipelineVizProps {
  telemetry?: Telemetry;
}

// Coordinate system for the pipeline stages
const STAGES = {
  producer: { x: 50, y: 150, label: "Producer" },
  rawTopic: { x: 200, y: 150, label: "Raw Topic" },
  redis: { x: 350, y: 150, label: "Redis Gate" },
  cache: { x: 500, y: 80, label: "Cache" },
  api: { x: 500, y: 220, label: "User API" },
  enrich: { x: 650, y: 150, label: "Enrichment" },
  enrichedTopic: { x: 800, y: 150, label: "Enriched" },
  dlq: { x: 650, y: 290, label: "DLQ" },
};

export function PipelineViz({ telemetry }: PipelineVizProps) {
  const [particles, setParticles] = useState<Array<{ id: string, type: string, stage: string, path: string[], progress: number }>>([]);
  const prevEventsRef = useRef<RecentEvent[]>([]);

  useEffect(() => {
    if (!telemetry?.recentEvents) return;
    
    // Find new events
    const newEvents = telemetry.recentEvents.filter(
      ev => !prevEventsRef.current.some(p => p.id === ev.id)
    );
    
    if (newEvents.length > 0) {
      const newParticles = newEvents.map(ev => {
        let path: string[] = [];
        
        switch (ev.type) {
          case "RAW_PRODUCED":
            path = ["producer", "rawTopic"];
            break;
          case "DUPLICATE_BLOCKED":
            path = ["rawTopic", "redis"];
            break;
          case "CACHE_HIT":
            path = ["redis", "cache", "enrich", "enrichedTopic"];
            break;
          case "CACHE_MISS":
            path = ["redis", "api"];
            break;
          case "API_RETRY":
            path = ["api", "api"]; // Loop back
            break;
          case "API_FAIL":
            path = ["api", "dlq"];
            break;
          case "ENRICHED":
            path = ["api", "enrich", "enrichedTopic"];
            break;
          case "DEAD_LETTER":
            path = ["api", "dlq"];
            break;
        }
        
        return {
          id: ev.id,
          type: ev.type,
          stage: path[0] || "producer",
          path,
          progress: 0
        };
      }).filter(p => p.path.length > 0);
      
      setParticles(prev => [...prev, ...newParticles].slice(-20)); // Keep max 20 particles
    }
    
    prevEventsRef.current = telemetry.recentEvents;
  }, [telemetry?.recentEvents]);

  // Automatically remove old particles
  useEffect(() => {
    if (particles.length > 0) {
      const timer = setTimeout(() => {
        setParticles(prev => prev.filter(p => p.progress < 1));
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [particles]);

  const Node = ({ id, x, y, label, type = "default" }: { id: string, x: number, y: number, label: string, type?: "default" | "db" | "topic" }) => {
    return (
      <g transform={`translate(${x}, ${y})`}>
        {type === "db" ? (
          <>
            <ellipse cx="0" cy="-15" rx="30" ry="10" className="fill-card stroke-border stroke-2" />
            <path d="M-30,-15 v30 a30,10 0 0,0 60,0 v-30" className="fill-card stroke-border stroke-2" />
            <ellipse cx="0" cy="15" rx="30" ry="10" className="fill-transparent stroke-border stroke-2" />
          </>
        ) : type === "topic" ? (
          <rect x="-35" y="-20" width="70" height="40" rx="8" className="fill-card/50 stroke-primary/50 stroke-2" />
        ) : (
          <rect x="-40" y="-20" width="80" height="40" rx="4" className="fill-card stroke-border stroke-2" />
        )}
        <text x="0" y={type === "db" ? 4 : 4} textAnchor="middle" alignmentBaseline="middle" className="text-[10px] font-mono fill-foreground pointer-events-none">
          {label}
        </text>
      </g>
    );
  };

  const Edge = ({ from, to, curved = false }: { from: {x:number,y:number}, to: {x:number,y:number}, curved?: boolean }) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    
    let path = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
    if (curved) {
      path = `M ${from.x} ${from.y} C ${from.x + dx/2} ${from.y}, ${from.x + dx/2} ${to.y}, ${to.x} ${to.y}`;
    }

    return (
      <path 
        d={path} 
        className="stroke-border/50 stroke-2 fill-none pipeline-path" 
      />
    );
  };

  return (
    <div className="w-full h-full min-h-[300px] bg-[#0a0f18] rounded-xl border border-primary/20 relative overflow-hidden flex items-center justify-center dashboard-grid">
      {/* Background grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]"></div>
      
      {/* Glow effects */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[200px] bg-primary/5 blur-[100px] rounded-full pointer-events-none"></div>

      <svg width="100%" height="100%" viewBox="0 0 900 350" preserveAspectRatio="xMidYMid meet" className="relative z-10">
        {/* Edges */}
        <Edge from={STAGES.producer} to={STAGES.rawTopic} />
        <Edge from={STAGES.rawTopic} to={STAGES.redis} />
        <Edge from={STAGES.redis} to={STAGES.cache} curved />
        <Edge from={STAGES.redis} to={STAGES.api} curved />
        <Edge from={STAGES.cache} to={STAGES.enrich} curved />
        <Edge from={STAGES.api} to={STAGES.enrich} curved />
        <Edge from={STAGES.enrich} to={STAGES.enrichedTopic} />
        <Edge from={STAGES.api} to={STAGES.dlq} curved />

        {/* Nodes */}
        <Node id="producer" {...STAGES.producer} />
        <Node id="rawTopic" {...STAGES.rawTopic} type="topic" />
        <Node id="redis" {...STAGES.redis} type="db" />
        <Node id="cache" {...STAGES.cache} type="db" />
        <Node id="api" {...STAGES.api} />
        <Node id="enrich" {...STAGES.enrich} />
        <Node id="enrichedTopic" {...STAGES.enrichedTopic} type="topic" />
        <Node id="dlq" {...STAGES.dlq} type="topic" />

        {/* Particles */}
        <AnimatePresence>
          {particles.map(p => {
            const startNode = STAGES[p.path[0] as keyof typeof STAGES];
            const endNode = STAGES[p.path[1] as keyof typeof STAGES];
            
            if (!startNode || !endNode) return null;

            let color = "#0ea5e9"; // primary
            if (p.type.includes("FAIL") || p.type.includes("DEAD")) color = "#ef4444"; // destructive
            else if (p.type.includes("HIT") || p.type.includes("ENRICHED")) color = "#22c55e"; // success
            else if (p.type.includes("RETRY") || p.type.includes("BLOCKED")) color = "#f59e0b"; // warning

            return (
              <motion.circle
                key={p.id}
                r="4"
                fill={color}
                className="drop-shadow-[0_0_8px_rgba(var(--primary),0.8)]"
                initial={{ cx: startNode.x, cy: startNode.y, opacity: 0 }}
                animate={{ cx: endNode.x, cy: endNode.y, opacity: [0, 1, 1, 0] }}
                transition={{ duration: 1, ease: "easeInOut" }}
                onAnimationComplete={() => {
                  setParticles(prev => prev.map(px => px.id === p.id ? { ...px, progress: 1 } : px));
                }}
              />
            );
          })}
        </AnimatePresence>
      </svg>

      {/* Pipeline Legend */}
      <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-6 px-4 py-2 bg-background/40 backdrop-blur-sm border-t border-white/5">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#0ea5e9] shadow-[0_0_8px_rgba(14,165,233,0.5)]"></div>
          <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Raw event</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#f59e0b] shadow-[0_0_8px_rgba(245,158,11,0.5)]"></div>
          <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Duplicate blocked</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.5)]"></div>
          <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Cache hit</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#f97316] shadow-[0_0_8px_rgba(249,115,22,0.5)]"></div>
          <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">API retry</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#ef4444] shadow-[0_0_8px_rgba(239,68,68,0.5)]"></div>
          <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Dead-lettered</span>
        </div>
      </div>
    </div>
  );
}
