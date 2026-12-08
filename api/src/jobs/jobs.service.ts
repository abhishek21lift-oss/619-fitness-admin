import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";
import { MessagingService } from "../messaging/messaging.service.js";
import { GatewayWebhooksService } from "../payments/gateway-webhooks.service.js";
import { RemindersService } from "../reminders/reminders.service.js";

const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 60_000 }
};

@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private remindersQueue?: Queue;
  private webhooksQueue?: Queue;
  private messagesQueue?: Queue;
  private workers: Worker[] = [];
  private started = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reminders: RemindersService,
    private readonly webhooks: GatewayWebhooksService,
    private readonly messaging: MessagingService
  ) {}

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    try {
      const connection = { url: loadEnv().REDIS_URL };
      this.remindersQueue = new Queue("reminders", { connection });
      this.webhooksQueue = new Queue("webhooks", { connection });
      this.messagesQueue = new Queue("messages", { connection });
      const branches = await this.prisma.branch.findMany({
        select: { id: true, timezone: true }
      });
      for (const branch of branches) await this.syncBranch(branch);
      await this.webhooksQueue.upsertJobScheduler(
        "webhook-retry",
        { pattern: "*/10 * * * *" },
        { name: "retry", opts: JOB_OPTIONS }
      );
      await this.messagesQueue.upsertJobScheduler(
        "message-delivery",
        { pattern: "*/1 * * * *" },
        { name: "deliver", opts: JOB_OPTIONS }
      );
      this.workers = [
        new Worker<{ branchId: number }>(
          "reminders",
          (job) => this.reminders.runForBranch(job.data.branchId),
          { connection, concurrency: 2 }
        ),
        new Worker("webhooks", () => this.webhooks.retryFailed(), {
          connection,
          concurrency: 1
        }),
        new Worker("messages", () => this.messaging.processQueue(), {
          connection,
          concurrency: 1
        })
      ];
      for (const worker of this.workers) {
        worker.on("failed", (job, error) =>
          this.logger.error(`Job ${job?.name ?? "unknown"} failed`, error.stack)
        );
      }
    } catch (error) {
      this.logger.error(
        "Jobs failed to start",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async syncBranch(branch: { id: number; timezone: string }): Promise<void> {
    if (!this.remindersQueue) return;
    try {
      await this.remindersQueue.upsertJobScheduler(
        `reminders:${branch.id}`,
        { pattern: "0 8 * * *", tz: branch.timezone },
        { name: "daily", data: { branchId: branch.id }, opts: JOB_OPTIONS }
      );
    } catch (error) {
      this.logger.error(
        `Reminder schedule failed for branch ${branch.id}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    await Promise.all([
      this.remindersQueue?.close(),
      this.webhooksQueue?.close(),
      this.messagesQueue?.close()
    ]);
  }
}
