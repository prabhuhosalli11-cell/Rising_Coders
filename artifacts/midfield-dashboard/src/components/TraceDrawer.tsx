import React from "react";
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetEventTrace } from "@workspace/api-client-react";
import { Clock, CheckCircle2, AlertCircle, HelpCircle } from "lucide-react";

interface TraceDrawerProps {
  eventId: string | null;
  onClose: () => void;
}

const OUTCOME_COLORS: Record<string, string> = {
  SUCCESS: "bg-success/10 text-success border-success/20",
  FAILURE: "bg-destructive/10 text-destructive border-destructive/20",
  SKIPPED: "bg-slate-500/10 text-slate-500 border-slate-500/20",
};

export function TraceDrawer({ eventId, onClose }: TraceDrawerProps) {
  const { data: trace, isLoading, error } = useGetEventTrace(eventId || "", {
    query: {
      enabled: !!eventId,
      retry: false,
    }
  });

  const isOpen = !!eventId;

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-[400px] sm:w-[540px] bg-card border-l border-border/50 backdrop-blur-xl">
        <SheetHeader className="mb-6">
          <SheetTitle className="text-xl font-mono flex items-center gap-2">
            <Clock className="w-5 h-5 text-cyan-400" />
            Event Trace
          </SheetTitle>
        </SheetHeader>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <AlertCircle className="w-12 h-12 text-destructive mb-4 opacity-50" />
            <h3 className="text-lg font-medium">Trace Expired</h3>
            <p className="text-sm text-muted-foreground mt-2">
              The detailed trace for this event is no longer available in the buffer.
            </p>
          </div>
        ) : trace ? (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-4 bg-white/5 p-4 rounded-lg border border-white/10">
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Event ID</span>
                <p className="text-xs font-mono truncate">{trace.eventId}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">User ID</span>
                <p className="text-xs font-mono">{trace.userId || "Unknown"}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Action</span>
                <p className="text-xs font-mono">{trace.action}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Outcome</span>
                <div>
                  <Badge variant="outline" className={`text-[10px] ${OUTCOME_COLORS[trace.outcome] || "bg-white/10"}`}>
                    {trace.outcome}
                  </Badge>
                </div>
              </div>
              <div className="col-span-2 pt-2 border-t border-white/5">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total Processing Time</span>
                <p className="text-3xl font-mono font-bold text-cyan-400">{trace.totalMs} <span className="text-sm font-normal text-muted-foreground">ms</span></p>
              </div>
            </div>

            <div className="relative pl-6 space-y-6">
              <div className="absolute left-[7px] top-2 bottom-2 w-[2px] bg-border/50" />
              
              {trace.stages.map((stage, i) => (
                <div key={i} className="relative">
                  <div className="absolute -left-[23px] top-1.5 w-4 h-4 rounded-full bg-card border-2 border-cyan-500/50 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                  </div>
                  <div className="flex justify-between items-start">
                    <h4 className="text-sm font-bold text-foreground">{stage.stage}</h4>
                    <span className="text-xs font-mono text-cyan-400">{stage.durationMs}ms</span>
                  </div>
                  {stage.detail && (
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {stage.detail}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground/50 font-mono mt-1">
                    T +{stage.t}ms
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
