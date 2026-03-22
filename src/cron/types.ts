export interface CronSchedule {
  kind: "at" | "every" | "cron";
  atMs?: number;      // One-time timestamp (kind: "at")
  everyMs?: number;   // Interval in ms (kind: "every")
  expr?: string;      // Cron expression (kind: "cron")
}

export interface CronPayload {
  kind: "system_event" | "agent_turn";
  message: string;
  deliver: boolean;    // Send to channel
  channel?: string;
  to?: string;
}

export interface CronJob {
  id: string;
  name: string;
  enabled: boolean;
  schedule: CronSchedule;
  payload: CronPayload;
  state: {
    lastRun?: string;
    nextRun?: string;
    runCount: number;
  };
}

export interface CronJobCreate {
  name: string;
  schedule: CronSchedule;
  payload: CronPayload;
  enabled?: boolean;
}