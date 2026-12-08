import { Injectable, Logger } from "@nestjs/common";
import { writeAudit } from "../common/audit.js";
import { dateOnly, kolkataDateTime, todayISO } from "../common/dates.js";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";
import { RealtimeGateway } from "../realtime/realtime.gateway.js";

type Punch = { pin: string; at: Date; status: "in" | "out" };

function parsePunch(line: string): Punch | null {
  const parts = line.trim().split(/\s*\t\s*/);
  if (parts.length < 2) return null;
  const pin = parts[0].trim();
  const stamp = parts[1].trim().replace("T", " ");
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?::\d{2})?$/.exec(stamp);
  const status = (parts[2] ?? "0").trim();
  if (!pin || !match || (status !== "0" && status !== "1")) return null;
  const at = kolkataDateTime(match[1], match[2]);
  if (Number.isNaN(at.getTime())) return null;
  return { pin, at, status: status === "0" ? "in" : "out" };
}

@Injectable()
export class IclockService {
  private readonly logger = new Logger(IclockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway
  ) {}

  tokenOk(key: string | undefined): boolean {
    const token = loadEnv().BIOMETRIC_PUSH_TOKEN;
    return !token || key === token;
  }

  async handshake(serial: string | undefined): Promise<string> {
    if (!serial) return "OK";
    const device = await this.findDevice(serial);
    if (!device) return "OK";
    return [
      `GET OPTION FROM: ${serial}`,
      "Stamp=9999",
      "OpStamp=9999",
      "ErrorDelay=30",
      "Delay=10",
      "TransTimes=00:00;14:05",
      "TransInterval=1",
      "TransFlag=TransData AttLog OpLog",
      "TimeZone=5.5",
      "Realtime=1",
      "Encrypt=0"
    ].join("\n");
  }

  async record(serial: string | undefined, body: string): Promise<string> {
    if (!serial) return "OK";
    const device = await this.findDevice(serial);
    if (!device?.branchId) return "OK";
    const punches = body
      .split(/\r?\n/)
      .map(parsePunch)
      .filter((punch): punch is Punch => punch !== null);
    for (const punch of punches) {
      try {
        await this.applyPunch(device.branchId, punch);
      } catch (error) {
        this.logger.error(
          `Biometric punch failed for ${serial}`,
          error instanceof Error ? error.stack : undefined
        );
      }
    }
    return "OK";
  }

  private findDevice(serial: string) {
    return this.prisma.biometricDevice.findFirst({
      where: { serialNumber: serial, active: true },
      select: { id: true, branchId: true }
    });
  }

  private async applyPunch(branchId: number, punch: Punch) {
    const client = await this.prisma.client.findFirst({
      where: {
        branchId,
        status: { not: "deleted" },
        OR: [
          { code: punch.pin },
          ...(/^\d+$/.test(punch.pin) ? [{ id: Number(punch.pin) }] : [])
        ]
      },
      select: { id: true }
    });
    if (!client) return;

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${client.id}`}))::text AS lock`;
      // shortcut: an open row from a previous day blocks the next check-in until staff close it.
      const open = await tx.attendance.findFirst({
        where: { clientId: client.id, checkoutAt: null },
        orderBy: { checkinAt: "desc" },
        select: { id: true, checkinAt: true }
      });

      if (punch.status === "in") {
        if (open) return null;
        const day = dateOnly(todayISO(punch.at));
        const subscription = await tx.subscription.findFirst({
          where: {
            clientId: client.id,
            branchId,
            status: "active",
            startDate: { lte: day },
            endDate: { gte: day }
          },
          orderBy: { endDate: "desc" },
          select: { id: true }
        });
        if (!subscription) return null;
        const created = await tx.attendance.create({
          data: {
            branchId,
            clientId: client.id,
            subscriptionId: subscription.id,
            checkinAt: punch.at,
            source: "biometric",
            createdBy: null
          }
        });
        await writeAudit(tx, {
          branchId,
          userId: null,
          action: "attendance.checkin",
          entity: "attendance",
          entityId: created.id,
          details: { clientId: client.id, source: "biometric" }
        });
        return { id: created.id, event: "attendance.checkin" as const };
      }

      if (!open || punch.at <= open.checkinAt) return null;
      await tx.attendance.update({
        where: { id: open.id },
        data: { checkoutAt: punch.at }
      });
      await writeAudit(tx, {
        branchId,
        userId: null,
        action: "attendance.checkout",
        entity: "attendance",
        entityId: open.id
      });
      return { id: open.id, event: "attendance.checkout" as const };
    });

    if (result) {
      this.realtime.emitToBranch(branchId, result.event, {
        attendanceId: result.id,
        clientId: client.id
      });
    }
  }
}
