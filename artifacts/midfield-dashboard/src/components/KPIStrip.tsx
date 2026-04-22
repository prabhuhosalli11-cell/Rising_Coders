import { useEffect, useState } from "react";
import { Telemetry } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { motion, AnimatePresence } from "framer-motion";

interface KPIStripProps {
  telemetry?: Telemetry;
}

function KpiCard({ title, value, variant = "default", diff }: { title: string, value: number, variant?: "default" | "primary" | "success" | "warning" | "destructive", diff?: number }) {
  const [prev, setPrev] = useState(value);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (value !== prev) {
      setAnimate(true);
      const t = setTimeout(() => setAnimate(false), 500);
      setPrev(value);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [value, prev]);

  const colors = {
    default: "text-foreground",
    primary: "text-primary glow-text",
    success: "text-success",
    warning: "text-warning",
    destructive: "text-destructive"
  };

  const borders = {
    default: "border-border/50",
    primary: "border-primary/20",
    success: "border-success/20",
    warning: "border-warning/20",
    destructive: "border-destructive/20"
  };

  return (
    <Card className={`p-4 flex flex-col justify-between bg-card/40 backdrop-blur ${borders[variant]} transition-colors duration-300 ${animate ? 'bg-card/80' : ''}`}>
      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">
        {title}
      </span>
      <div className="flex items-baseline justify-between">
        <motion.span 
          key={value}
          initial={{ opacity: 0.5, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className={`text-2xl font-mono font-bold ${colors[variant]}`}
        >
          {value.toLocaleString()}
        </motion.span>
        {diff !== undefined && diff > 0 && (
          <span className="text-xs font-mono text-success">+{diff}</span>
        )}
      </div>
    </Card>
  );
}

export function KPIStrip({ telemetry }: KPIStripProps) {
  if (!telemetry) return null;

  const Group = ({ title, children }: { title: string, children: React.ReactNode }) => (
    <Card className="flex flex-col p-4 bg-card/20 border-border/30 gap-4">
      <h4 className="text-[10px] font-mono font-bold text-primary tracking-[0.2em] uppercase">
        {title}
      </h4>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-3">
        {children}
      </div>
    </Card>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 px-0">
      <Group title="Throughput">
        <KpiCard title="Throughput/sec" value={telemetry.throughputPerSec} variant="primary" />
        <KpiCard title="Processed" value={telemetry.messagesProcessed} />
        <KpiCard title="Enriched" value={telemetry.enrichedProduced} variant="primary" />
        <KpiCard title="Raw Queue" value={telemetry.rawQueueDepth} />
        <KpiCard title="Enriched Queue" value={telemetry.enrichedQueueDepth} />
      </Group>

      <Group title="Idempotency">
        <KpiCard title="Duplicates Blocked" value={telemetry.messagesDroppedDuplicate} variant="warning" />
        <KpiCard title="Idempotency Keys" value={telemetry.idempotencyKeys} />
      </Group>

      <Group title="Cache">
        <KpiCard title="Cache Hits" value={telemetry.cacheHits} variant="success" />
        <KpiCard title="Cache Misses" value={telemetry.cacheMisses} />
        <KpiCard title="Cache Size" value={telemetry.cacheSize} />
      </Group>

      <Group title="API & Failures">
        <KpiCard title="API Calls" value={telemetry.apiCalls} />
        <KpiCard title="API Retries" value={telemetry.apiRetries} variant="warning" />
        <KpiCard title="API Fails" value={telemetry.apiFails} variant="destructive" />
        <KpiCard title="Dead Letters" value={telemetry.deadLetters} variant="destructive" />
      </Group>
    </div>
  );
}
