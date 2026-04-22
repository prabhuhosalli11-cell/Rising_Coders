import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useSendEvent, useListUsers, getGetTelemetryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Send, RefreshCw, Copy, Skull, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const formSchema = z.object({
  eventId: z.string().min(1, "Required"),
  userId: z.string().min(1, "Required"),
  action: z.string().min(1, "Required"),
});

export function SendEventForm() {
  const queryClient = useQueryClient();
  const sendEvent = useSendEvent();
  const { data: users } = useListUsers();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      eventId: crypto.randomUUID(),
      userId: "",
      action: "login",
    },
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    sendEvent.mutate({ data: values }, {
      onSuccess: () => {
        toast.success("Event sent successfully");
        queryClient.invalidateQueries({ queryKey: getGetTelemetryQueryKey() });
        form.setValue("eventId", crypto.randomUUID());
      },
      onError: (err) => {
        toast.error("Failed to send event");
      }
    });
  };

  const handleQuickTest = async (type: 'duplicate' | 'dead_letter' | 'cache_hit') => {
    const defaultAction = "purchase";
    
    if (type === 'duplicate') {
      const eventId = crypto.randomUUID();
      const userId = users?.[0]?.id || "user_001";
      const payload = { eventId, userId, action: defaultAction };
      
      // Dispatch twice
      sendEvent.mutate({ data: payload });
      setTimeout(() => {
        sendEvent.mutate({ data: payload }, {
          onSuccess: () => toast.success("Duplicate events dispatched"),
        });
      }, 100);
    } else if (type === 'dead_letter') {
      sendEvent.mutate({ 
        data: { eventId: crypto.randomUUID(), userId: "user_999", action: defaultAction } 
      }, {
        onSuccess: () => toast.success("Dead letter event dispatched"),
      });
    } else if (type === 'cache_hit') {
      const userId = "user_002";
      sendEvent.mutate({ data: { eventId: crypto.randomUUID(), userId, action: defaultAction } });
      setTimeout(() => {
        sendEvent.mutate({ data: { eventId: crypto.randomUUID(), userId, action: defaultAction } }, {
          onSuccess: () => toast.success("Cache hit events dispatched"),
        });
      }, 500);
    }
  };

  return (
    <div className="space-y-8">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="eventId"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] uppercase font-mono text-muted-foreground">Event ID</FormLabel>
                <FormControl>
                  <div className="flex gap-2">
                    <Input {...field} className="font-mono text-xs bg-black/20" />
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="icon"
                      onClick={() => form.setValue("eventId", crypto.randomUUID())}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="userId"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] uppercase font-mono text-muted-foreground">User ID</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="e.g. user_123 or user_999 (fail)" className="font-mono text-xs bg-black/20" />
                </FormControl>
                <div className="flex flex-wrap gap-1 mt-2">
                  {users?.slice(0, 3).map(u => (
                    <Badge 
                      key={u.id} 
                      variant="outline" 
                      className="cursor-pointer hover:bg-primary/20 text-[10px] font-mono"
                      onClick={() => form.setValue("userId", u.id)}
                    >
                      {u.id}
                    </Badge>
                  ))}
                  <Badge 
                    variant="outline" 
                    className="cursor-pointer border-destructive/30 text-destructive hover:bg-destructive/20 text-[10px] font-mono"
                    onClick={() => form.setValue("userId", "user_999")}
                  >
                    user_999 (fail)
                  </Badge>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="action"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] uppercase font-mono text-muted-foreground">Action</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger className="bg-black/20 font-mono text-xs">
                      <SelectValue placeholder="Select action" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="login" className="text-xs font-mono">login</SelectItem>
                    <SelectItem value="purchase" className="text-xs font-mono">purchase</SelectItem>
                    <SelectItem value="logout" className="text-xs font-mono">logout</SelectItem>
                    <SelectItem value="view_item" className="text-xs font-mono">view_item</SelectItem>
                    <SelectItem value="signup" className="text-xs font-mono">signup</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button type="submit" disabled={sendEvent.isPending} className="w-full bg-primary text-primary-foreground glow-border font-mono uppercase text-xs tracking-wider">
            <Send className="w-4 h-4 mr-2" />
            Dispatch Event
          </Button>
        </form>
      </Form>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Separator className="flex-1 bg-border/50" />
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest px-2">Quick Tests</span>
          <Separator className="flex-1 bg-border/50" />
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Button 
              variant="outline" 
              className="w-full justify-start h-auto py-2.5 border-amber-500/20 hover:border-amber-500/50 hover:bg-amber-500/5"
              onClick={() => handleQuickTest('duplicate')}
            >
              <Copy className="w-4 h-4 mr-3 text-amber-500" />
              <div className="flex flex-col items-start">
                <span className="text-xs font-bold font-mono">FORCE DUPLICATE</span>
              </div>
            </Button>
            <p className="text-[9px] text-muted-foreground font-mono leading-tight px-1">Dispatches the same eventId twice in a row to test idempotency.</p>
          </div>

          <div className="space-y-1.5">
            <Button 
              variant="outline" 
              className="w-full justify-start h-auto py-2.5 border-red-500/20 hover:border-red-500/50 hover:bg-red-500/5"
              onClick={() => handleQuickTest('dead_letter')}
            >
              <Skull className="w-4 h-4 mr-3 text-red-500" />
              <div className="flex flex-col items-start">
                <span className="text-xs font-bold font-mono">FORCE DEAD LETTER</span>
              </div>
            </Button>
            <p className="text-[9px] text-muted-foreground font-mono leading-tight px-1">Dispatches with userId=user_999 to trigger a lookup failure.</p>
          </div>

          <div className="space-y-1.5">
            <Button 
              variant="outline" 
              className="w-full justify-start h-auto py-2.5 border-emerald-500/20 hover:border-emerald-500/50 hover:bg-emerald-500/5"
              onClick={() => handleQuickTest('cache_hit')}
            >
              <Zap className="w-4 h-4 mr-3 text-emerald-500" />
              <div className="flex flex-col items-start">
                <span className="text-xs font-bold font-mono">SHOW CACHE HIT</span>
              </div>
            </Button>
            <p className="text-[9px] text-muted-foreground font-mono leading-tight px-1">Dispatches twice for user_002 to demonstrate profile caching.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
