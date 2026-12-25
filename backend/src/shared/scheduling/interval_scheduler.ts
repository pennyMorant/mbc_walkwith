import type { FastifyBaseLogger } from "fastify";

import { loggableError } from "../db/database_error_log.js";

export type SchedulerLogger = Pick<FastifyBaseLogger, "info" | "warn">;

type IntervalSchedulerOptions = {
  name: string;
  intervalMs: number;
  // The signal is aborted when the scheduler stops: a run of several steps
  // ends after its current one.
  run: (signal: AbortSignal) => Promise<void>;
};

// Closing the app waits this long for a run in progress.
const stopTimeoutMs = 5_000;

/**
 * Backend-owned periodic work of this process: one run at a time, a failed
 * run is logged and the next one still starts. Work shared with other API
 * processes claims its rows itself.
 */
export class IntervalScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private current: Promise<void> | null = null;
  private stopping = new AbortController();

  constructor(
    private readonly logger: SchedulerLogger,
    private readonly options: IntervalSchedulerOptions
  ) {}

  start() {
    if (this.timer) {
      return;
    }
    this.stopping = new AbortController();
    this.timer = setInterval(() => {
      void this.runOnce();
    }, Math.max(this.options.intervalMs, 1000));
    this.timer.unref?.();
  }

  /** Starts no more runs and waits for the one in progress. */
  async stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopping.abort();
    if (this.current) {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        this.current,
        new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, stopTimeoutMs);
        })
      ]);
      clearTimeout(timeout);
    }
  }

  async runOnce() {
    if (this.current) {
      return;
    }
    this.current = this.run();
    try {
      await this.current;
    } finally {
      this.current = null;
    }
  }

  private async run() {
    try {
      await this.options.run(this.stopping.signal);
    } catch (error) {
      this.logger.warn(
        { err: loggableError(error) },
        `${this.options.name} failed`
      );
    }
  }
}
