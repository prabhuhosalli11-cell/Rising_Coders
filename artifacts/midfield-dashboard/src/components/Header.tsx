import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRunPipeline, useResetPipeline, getGetTelemetryQueryKey, Telemetry } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, Power, RefreshCw, Send, Play } from "lucide-react";
import { toast } from "sonner";
import { SendEventForm } from "./SendEventForm";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface HeaderProps {
  isConnected: boolean;
  uptimeSeconds?: number;
  telemetry?: Telemetry;
}

function formatUptime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function Header({ isConnected, uptimeSeconds = 0, telemetry }: HeaderProps) {
  const queryClient = useQueryClient();
  const runPipeline = useRunPipeline();
  const resetPipeline = useResetPipeline();

  const handleRun = () => {
    runPipeline.mutate(undefined, {
      onSuccess: () => {
        toast.success("Pipeline started");
        queryClient.invalidateQueries({ queryKey: getGetTelemetryQueryKey() });
      },
      onError: () => toast.error("Failed to start pipeline")
    });
  };

  const handleReset = () => {
    resetPipeline.mutate(undefined, {
      onSuccess: () => {
        toast.success("Pipeline reset");
        queryClient.invalidateQueries({ queryKey: getGetTelemetryQueryKey() });
      },
      onError: () => toast.error("Failed to reset pipeline")
    });
  };

  const inFlightStatus = (telemetry?.rawQueueDepth ?? 0) > 0 ? "PROCESSING" : "IDLE";

  return (
    <>
      <header className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-card/50 backdrop-blur-sm z-10 sticky top-0">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="relative flex h-3 w-3">
              {isConnected && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              )}
              <span className={`relative inline-flex rounded-full h-3 w-3 ${isConnected ? 'bg-primary glow-border' : 'bg-destructive glow-border-destructive'}`}></span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground glow-text">MIDFIELD DATA CONTROL</h1>
          </div>
          
          <div className="flex items-center gap-4 text-sm text-muted-foreground font-mono">
            <div className="flex items-center gap-1.5">
              <Activity className="w-4 h-4" />
              <span>{isConnected ? "WS: CONNECTED" : "WS: DISCONNECTED"}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Power className="w-4 h-4" />
              <span>UPTIME: {formatUptime(uptimeSeconds)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="border-primary/20 hover:border-primary/50 text-primary hover:text-primary transition-all">
                <Send className="w-4 h-4 mr-2" />
                Send Custom Event
              </Button>
            </SheetTrigger>
            <SheetContent className="w-[480px] sm:max-w-[480px] border-l border-primary/20 bg-card/95 backdrop-blur overflow-y-auto">
              <SheetHeader className="mb-8">
                <SheetTitle className="glow-text text-xl font-mono uppercase tracking-tight">Dispatch Single Event</SheetTitle>
                <SheetDescription className="text-muted-foreground font-mono text-xs">
                  Inject one event into the pipeline to test specific behaviors.
                </SheetDescription>
              </SheetHeader>
              <SendEventForm />
            </SheetContent>
          </Sheet>

          <Button 
            variant="outline" 
            onClick={handleReset}
            disabled={resetPipeline.isPending}
            className="border-destructive/20 hover:border-destructive/50 text-destructive hover:text-destructive transition-all font-mono"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${resetPipeline.isPending ? 'animate-spin' : ''}`} />
            RESET
          </Button>
          
          <Button 
            onClick={handleRun}
            disabled={runPipeline.isPending}
            className="bg-primary text-primary-foreground hover:bg-primary/90 glow-border font-mono"
          >
            <Play className="w-4 h-4 mr-2" />
            RUN PIPELINE
          </Button>
        </div>
      </header>
      
      <div className="w-full bg-background border-b border-border/50 px-6 py-2 flex items-center justify-between text-[10px] font-mono tracking-wider">
        <div className="text-muted-foreground/60 uppercase">
          REAL-TIME KAFKA EVENT ENRICHMENT PIPELINE — IN-MEMORY SIMULATION
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">QUEUED:</span>
            <span className="text-primary font-bold">{telemetry?.rawQueueDepth ?? 0}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">IN-FLIGHT:</span>
            <span className={`font-bold ${inFlightStatus === "PROCESSING" ? "text-amber-500 animate-pulse" : "text-muted-foreground"}`}>
              {inFlightStatus}
            </span>
          </div>
          {telemetry?.scenario && (
            <div className="flex items-center gap-2 bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
              <span className="text-muted-foreground">SCENARIO:</span>
              <span className="text-primary font-bold uppercase">{telemetry.scenario.replace('_', ' ')}</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
