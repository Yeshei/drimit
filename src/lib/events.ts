import { EventEmitter } from "node:events";
import type { AgentRole, JobStatus } from "@/types/studio";

export interface StudioEvent {
  id: string;
  timestamp: string;
  projectId: string;
  agentRole: AgentRole;
  status: JobStatus | "info";
  message: string;
  progressPct?: number;
  costUsd?: number;
}

class StudioEventBus extends EventEmitter {
  private history: StudioEvent[] = [];
  private readonly maxHistory = 60;

  publish(event: Omit<StudioEvent, "id" | "timestamp">) {
    const fullEvent: StudioEvent = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    };
    this.history.unshift(fullEvent);
    if (this.history.length > this.maxHistory) {
      this.history.length = this.maxHistory;
    }
    this.emit("studio-event", fullEvent);
    return fullEvent;
  }

  getRecent(projectId?: string): StudioEvent[] {
    if (!projectId) return [...this.history];
    return this.history.filter((e) => e.projectId === projectId);
  }
}

const globalForEvents = globalThis as unknown as {
  __bedahEventBus?: StudioEventBus;
};

export function getEventBus(): StudioEventBus {
  if (!globalForEvents.__bedahEventBus) {
    const bus = new StudioEventBus();
    bus.setMaxListeners(100);
    globalForEvents.__bedahEventBus = bus;
  }
  return globalForEvents.__bedahEventBus;
}
