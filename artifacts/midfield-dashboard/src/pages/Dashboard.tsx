import { useState, useEffect } from "react";
import { useGetTelemetry } from "@workspace/api-client-react";
import { useTelemetryWebSocket } from "@/hooks/use-websocket";
import { Header } from "@/components/Header";
import { KPIStrip } from "@/components/KPIStrip";
import { PipelineViz } from "@/components/PipelineViz";
import { RecentEvents } from "@/components/RecentEvents";
import { UserRoster } from "@/components/UserRoster";
import { MissionControl } from "@/components/MissionControl";
import { HistoryCharts } from "@/components/HistoryCharts";
import { TraceDrawer } from "@/components/TraceDrawer";
import { Button } from "@/components/ui/button";
import { Play, X, Info } from "lucide-react";
import { useRunPipeline, getGetTelemetryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Dashboard() {
  const queryClient = useQueryClient();
  const { data: initialTelemetry, isLoading } = useGetTelemetry();
  const { telemetry, isConnected } = useTelemetryWebSocket(initialTelemetry);
  const runPipeline = useRunPipeline();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [showDemoCoach, setShowDemoCoach] = useState(true);

  useEffect(() => {
    const dismissed = localStorage.getItem('midfield-demo-coach-dismissed');
    if (dismissed === 'true') {
      setShowDemoCoach(false);
    }
  }, []);

  const dismissCoach = () => {
    setShowDemoCoach(false);
    localStorage.setItem('midfield-demo-coach-dismissed', 'true');
  };

  const handleRun = () => {
    runPipeline.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetTelemetryQueryKey() });
      }
    });
  };

  if (isLoading && !telemetry) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 text-primary">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
        <div className="font-mono text-sm animate-pulse">INITIALIZING TELEMETRY...</div>
      </div>
    );
  }

  const hasEvents = telemetry && telemetry.messagesProcessed > 0;

  const SectionHeader = ({ num, title, subtitle }: { num: string, title: string, subtitle: string }) => (
    <div className="flex flex-col mb-4">
      <div className="flex items-center gap-2 text-[10px] font-mono tracking-widest text-primary font-bold">
        <span>{num}. {title}</span>
        <span className="text-muted-foreground/40">— {subtitle}</span>
      </div>
      <div className="h-[1px] w-full bg-gradient-to-r from-primary/50 to-transparent mt-1" />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-x-hidden">
      <Header isConnected={isConnected} uptimeSeconds={telemetry?.uptimeSeconds} telemetry={telemetry} />
      
      <main className="flex-1 flex flex-col p-4 gap-12 max-w-[1600px] mx-auto w-full pb-20">
        {/* Demo Coach Banner */}
        {showDemoCoach && (
          <Alert className="bg-primary/5 border-primary/20 backdrop-blur-sm flex items-center justify-between py-3 px-4">
            <div className="flex items-center gap-3">
              <Info className="w-4 h-4 text-primary" />
              <AlertDescription className="text-[11px] font-mono text-primary/80 leading-tight">
                <span className="font-bold text-primary mr-2 uppercase">Suggested demo flow:</span>
                1) Click 'Happy Path' to see baseline. 2) Click 'API Outage' to see retries and dead letters. 3) Click any event in the stream to see its full trace. 4) Drag failure-rate slider to mutate live behavior.
              </AlertDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={dismissCoach} className="h-7 text-[10px] font-mono text-primary/60 hover:text-primary hover:bg-primary/10">
              GOT IT, HIDE <X className="w-3 h-3 ml-1.5" />
            </Button>
          </Alert>
        )}

        {/* 1. Mission Control */}
        <section>
          <SectionHeader num="01" title="MISSION CONTROL" subtitle="Operator inputs" />
          <MissionControl telemetry={telemetry} />
        </section>

        {/* 2. Pipeline Viz */}
        <section>
          <SectionHeader num="02" title="LIVE PIPELINE" subtitle="Event flow visualization" />
          <div className="w-full min-h-[450px] relative">
            <PipelineViz telemetry={telemetry} />
            
            {!hasEvents && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm rounded-xl">
                <div className="p-8 text-center max-w-md space-y-4">
                  <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6 glow-border">
                    <Play className="w-8 h-8 text-primary ml-1" />
                  </div>
                  <h2 className="text-xl font-bold text-foreground">Pipeline Idle</h2>
                  <p className="text-muted-foreground text-sm">
                    No events processed yet. Run the demo pipeline or send a custom event to start watching data flow.
                  </p>
                  <Button onClick={handleRun} disabled={runPipeline.isPending} className="mt-4 bg-primary text-primary-foreground glow-border">
                    Run Pipeline Demo
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. KPI Strip */}
        <section>
          <SectionHeader num="03" title="TELEMETRY" subtitle="Counter snapshot" />
          <KPIStrip telemetry={telemetry} />
        </section>

        {/* 4. History Charts */}
        <section>
          <SectionHeader num="04" title="TIME-SERIES" subtitle="60-second rolling history" />
          <HistoryCharts history={telemetry?.history} />
        </section>

        {/* 5. Recent Events & User Roster */}
        <section>
          <SectionHeader num="05" title="EVENT STREAM" subtitle="Per-event audit log (click any row to inspect)" />
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[500px]">
            <div className="lg:col-span-3 h-full">
              <RecentEvents 
                events={telemetry?.recentEvents || []} 
                onTraceClick={(id) => setSelectedEventId(id)}
              />
            </div>
            <div className="lg:col-span-1 h-full">
              <UserRoster />
            </div>
          </div>
        </section>
      </main>

      <TraceDrawer 
        eventId={selectedEventId} 
        onClose={() => setSelectedEventId(null)} 
      />
    </div>
  );
}
