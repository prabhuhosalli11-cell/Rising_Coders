import { Telemetry } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { 
  CheckCircle2, 
  ShieldAlert, 
  Zap, 
  Search, 
  RotateCw, 
  XCircle, 
  Skull, 
  ArrowRight, 
  Info,
  ChevronRight
} from "lucide-react";

interface RecentEventsProps {
  events: Telemetry["recentEvents"];
  onTraceClick: (eventId: string) => void;
}

const TYPE_CONFIG: Record<string, { color: string, icon: any }> = {
  RAW_PRODUCED: { color: "bg-blue-500/10 text-blue-500 border-blue-500/20", icon: ArrowRight },
  DUPLICATE_BLOCKED: { color: "bg-warning/10 text-warning border-warning/20", icon: ShieldAlert },
  CACHE_HIT: { color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20", icon: Zap },
  CACHE_MISS: { color: "bg-slate-500/10 text-slate-500 border-slate-500/20", icon: Search },
  API_RETRY: { color: "bg-orange-500/10 text-orange-500 border-orange-500/20", icon: RotateCw },
  API_FAIL: { color: "bg-destructive/10 text-destructive border-destructive/20", icon: XCircle },
  ENRICHED: { color: "bg-primary/10 text-primary border-primary/20", icon: CheckCircle2 },
  DEAD_LETTER: { color: "bg-red-900/20 text-red-500 border-red-500/20", icon: Skull },
  INFO: { color: "bg-cyan-500/10 text-cyan-500 border-cyan-500/20", icon: Info },
};

export function RecentEvents({ events = [], onTraceClick }: RecentEventsProps) {
  return (
    <div className="flex flex-col h-full bg-card/30 border border-border/50 rounded-xl overflow-hidden backdrop-blur-sm">
      <div className="px-4 py-3 border-b border-border/50 bg-card/50">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">Recent Events</h3>
      </div>
      
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          <AnimatePresence initial={false}>
            {events.map((event) => {
              const hasTrace = !!event.eventId;
              const config = TYPE_CONFIG[event.type] || { color: "bg-white/10", icon: Info };
              const Icon = config.icon;

              return (
                <motion.div
                  key={event.id}
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  onClick={() => hasTrace && onTraceClick(event.eventId!)}
                  className={`group flex flex-col p-2 rounded-lg border border-transparent transition-all ${
                    hasTrace 
                      ? "cursor-pointer hover:bg-white/5 hover:border-white/10 active:scale-[0.98]" 
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <Badge variant="outline" className={`text-[10px] font-mono border flex items-center gap-1 px-1.5 ${config.color}`}>
                      <Icon className="w-3 h-3" />
                      {event.type}
                    </Badge>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })}
                    </span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-mono text-muted-foreground truncate flex-1">
                      {event.label}
                    </div>
                    {hasTrace && (
                      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/30 group-hover:text-cyan-400 transition-colors ml-2" />
                    )}
                  </div>
                  
                  {(event.eventId || event.userId) && (
                    <div className="flex items-center justify-between mt-1.5">
                      <div className="flex gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                        {event.eventId && (
                          <span className="text-[9px] font-mono text-muted-foreground bg-black/30 px-1.5 py-0.5 rounded">
                            id:{event.eventId.substring(0,8)}
                          </span>
                        )}
                        {event.userId && (
                          <span className="text-[9px] font-mono text-primary/70 bg-primary/10 px-1.5 py-0.5 rounded">
                            usr:{event.userId}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
          
          {events.length === 0 && (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Waiting for events...
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
