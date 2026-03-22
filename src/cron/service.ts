import { join } from "path";
import cron from "node-cron";
import { CronJob, CronJobCreate } from "./types.js";
import { CRON_DIR, ensureDir, readJsonFile, writeJsonFile, generateId } from "../utils/helpers.js";

type CronCallback = (job: CronJob) => Promise<string | void>;

export class CronService {
  private jobs: Map<string, CronJob> = new Map();
  private schedulers: Map<string, cron.ScheduledTask> = new Map();
  private callback: CronCallback;
  private jobsFile: string;

  constructor(callback: CronCallback) {
    this.callback = callback;
    this.jobsFile = join(CRON_DIR, "jobs.json");
  }

  async init(): Promise<void> {
    await ensureDir(CRON_DIR);
    await this.loadJobs();
  }

  private async loadJobs(): Promise<void> {
    const jobs = await readJsonFile<CronJob[]>(this.jobsFile);
    if (jobs) {
      for (const job of jobs) {
        this.jobs.set(job.id, job);
        if (job.enabled) {
          await this.scheduleJob(job);
        }
      }
    }
  }

  private async saveJobs(): Promise<void> {
    const jobs = Array.from(this.jobs.values());
    await writeJsonFile(this.jobsFile, jobs);
  }

  async addJob(create: CronJobCreate): Promise<CronJob> {
    const id = generateId();
    const job: CronJob = {
      id,
      name: create.name,
      enabled: create.enabled ?? true,
      schedule: create.schedule,
      payload: create.payload,
      state: {
        runCount: 0,
      },
    };

    this.jobs.set(id, job);

    if (job.enabled) {
      await this.scheduleJob(job);
    }

    await this.saveJobs();
    return job;
  }

  async removeJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;

    this.stopJob(id);
    this.jobs.delete(id);
    await this.saveJobs();
    return true;
  }

  async enableJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;

    job.enabled = true;
    await this.scheduleJob(job);
    await this.saveJobs();
    return true;
  }

  async disableJob(id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job) return false;

    job.enabled = false;
    this.stopJob(id);
    await this.saveJobs();
    return true;
  }

  async runJob(id: string): Promise<string | void> {
    const job = this.jobs.get(id);
    if (!job) return "Job not found";

    return this.executeJob(job);
  }

  getJob(id: string): CronJob | undefined {
    return this.jobs.get(id);
  }

  listJobs(): CronJob[] {
    return Array.from(this.jobs.values());
  }

  private async scheduleJob(job: CronJob): Promise<void> {
    if (this.schedulers.has(job.id)) {
      this.stopJob(job.id);
    }

    const schedule = job.schedule;
    let task: cron.ScheduledTask | null = null;

    if (schedule.kind === "cron" && schedule.expr) {
      task = cron.schedule(schedule.expr, async () => {
        await this.executeJob(job);
      });
    } else if (schedule.kind === "every" && schedule.everyMs) {
      const interval = schedule.everyMs;
      const cronExpr = this.msToCron(interval);
      task = cron.schedule(cronExpr, async () => {
        await this.executeJob(job);
      });
    } else if (schedule.kind === "at" && schedule.atMs) {
      const delay = schedule.atMs - Date.now();
      if (delay > 0) {
        setTimeout(async () => {
          await this.executeJob(job);
          await this.removeJob(job.id);
        }, delay);
      }
    }

    if (task) {
      this.schedulers.set(job.id, task);
    }
  }

  private stopJob(id: string): void {
    const task = this.schedulers.get(id);
    if (task) {
      task.stop();
      this.schedulers.delete(id);
    }
  }

  private async executeJob(job: CronJob): Promise<string | void> {
    console.log(`Executing cron job: ${job.name} (${job.id})`);

    job.state.lastRun = new Date().toISOString();
    job.state.runCount++;

    try {
      const result = await this.callback(job);
      await this.saveJobs();
      return result;
    } catch (error) {
      console.error(`Cron job ${job.name} failed:`, error);
    }
  }

  private msToCron(ms: number): string {
    // Convert milliseconds to a cron expression
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return "* * * * *"; // Every minute
    if (minutes < 60) return `*/${minutes} * * * *`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `0 */${hours} * * *`;
    return "0 0 * * *"; // Daily
  }

  async shutdown(): Promise<void> {
    for (const id of this.schedulers.keys()) {
      this.stopJob(id);
    }
  }
}