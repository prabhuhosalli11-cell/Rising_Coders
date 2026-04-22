import { useListUsers } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users, ServerCrash, CheckCircle2, AlertTriangle } from "lucide-react";

export function UserRoster() {
  const { data: users, isLoading } = useListUsers();

  return (
    <div className="flex flex-col h-full bg-card/30 border border-border/50 rounded-xl overflow-hidden backdrop-blur-sm">
      <div className="px-4 py-3 border-b border-border/50 bg-card/50 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold tracking-tight text-foreground">User Service Mock</h3>
        </div>
        <Badge variant="outline" className="text-[10px] font-mono bg-primary/10 text-primary border-primary/20">
          {users?.length || 0} PROFILES
        </Badge>
      </div>
      
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[1,2,3,4].map(i => (
                <div key={i} className="h-10 bg-white/5 rounded animate-pulse" />
              ))}
            </div>
          ) : (
            users?.map((user) => (
              <div key={user.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-white/5 border border-transparent transition-colors">
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-foreground">{user.name}</span>
                  <span className="text-[10px] font-mono text-muted-foreground">{user.id}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[9px] uppercase px-1.5 py-0 h-4 bg-black/20 text-muted-foreground">
                    {user.tier}
                  </Badge>
                  {user.status === "active" ? (
                    <CheckCircle2 className="w-3 h-3 text-success" />
                  ) : user.status === "flaky" ? (
                    <AlertTriangle className="w-3 h-3 text-warning" />
                  ) : (
                    <ServerCrash className="w-3 h-3 text-destructive" />
                  )}
                </div>
              </div>
            ))
          )}
          
          <div className="mt-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs">
            <div className="flex items-center gap-1.5 text-destructive font-semibold mb-1">
              <ServerCrash className="w-3.5 h-3.5" />
              Unknown Users Fail
            </div>
            <p className="text-[10px] text-destructive/80 leading-relaxed">
              Any user ID not in this list (e.g. user_999) will simulate an API failure and route to DLQ.
            </p>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
