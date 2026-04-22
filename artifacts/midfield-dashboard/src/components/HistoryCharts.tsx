import React, { useMemo } from "react";
import { 
  AreaChart, 
  Area, 
  ResponsiveContainer, 
  YAxis,
  XAxis,
  Tooltip
} from "recharts";
import { Card } from "@/components/ui/card";
import { Telemetry } from "@workspace/api-client-react";

interface HistoryChartsProps {
  history?: Telemetry["history"];
}

const ChartCard = React.memo(({ 
  label, 
  value, 
  data, 
  dataKey, 
  color, 
  formatter = (v: any) => v 
}: { 
  label: string; 
  value: string | number; 
  data: any[]; 
  dataKey: string; 
  color: string;
  formatter?: (v: any) => string;
}) => (
  <Card className="bg-card/30 border-border/50 p-4 overflow-hidden backdrop-blur-sm group hover:border-white/20 transition-colors">
    <div className="flex flex-col mb-4">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground group-hover:text-foreground transition-colors">
        {label}
      </span>
      <span className="text-2xl font-mono font-bold mt-1" style={{ color }}>
        {value}
      </span>
    </div>
    <div className="h-16 w-full -mx-4 -mb-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id={`gradient-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
              <stop offset="95%" stopColor={color} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={2}
            fillOpacity={1}
            fill={`url(#gradient-${dataKey})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  </Card>
));

ChartCard.displayName = "ChartCard";

export const HistoryCharts = React.memo(({ history = [] }: HistoryChartsProps) => {
  const latest = history[history.length - 1] || {
    throughput: 0,
    cacheHitRatio: 0,
    retryRate: 0,
    rawDepth: 0
  };

  const data = useMemo(() => history, [history]);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <ChartCard
        label="Throughput / sec"
        value={latest.throughput.toFixed(1)}
        data={data}
        dataKey="throughput"
        color="#22d3ee"
      />
      <ChartCard
        label="Cache Hit Ratio"
        value={`${(latest.cacheHitRatio * 100).toFixed(0)}%`}
        data={data}
        dataKey="cacheHitRatio"
        color="#10b981"
      />
      <ChartCard
        label="Retry Rate"
        value={`${(latest.retryRate * 100).toFixed(1)}%`}
        data={data}
        dataKey="retryRate"
        color="#f59e0b"
      />
      <ChartCard
        label="Raw Queue Depth"
        value={latest.rawDepth}
        data={data}
        dataKey="rawDepth"
        color="#ec4899"
      />
    </div>
  );
});

HistoryCharts.displayName = "HistoryCharts";
