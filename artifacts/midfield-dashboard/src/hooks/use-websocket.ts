import { useEffect, useRef, useState } from "react";
import { Telemetry } from "@workspace/api-client-react";

export function useTelemetryWebSocket(initialData?: Telemetry) {
  const [telemetry, setTelemetry] = useState<Telemetry | undefined>(initialData);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (initialData && !telemetry) {
      setTelemetry(initialData);
    }
  }, [initialData, telemetry]);

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    let isMounted = true;
    let reconnectTimer: NodeJS.Timeout;
    
    const connect = () => {
      if (!isMounted) return;
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        if (!isMounted) return;
        setIsConnected(true);
      };
      
      ws.onclose = () => {
        if (!isMounted) return;
        setIsConnected(false);
        reconnectTimer = setTimeout(connect, 2000);
      };
      
      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const message = JSON.parse(event.data);
          if (message.type === "telemetry" && message.data) {
            setTelemetry(message.data);
          }
        } catch (e) {
          console.error("Failed to parse WS message", e);
        }
      };
      
      wsRef.current = ws;
    };
    
    connect();
    
    return () => {
      isMounted = false;
      clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return { telemetry, isConnected };
}
