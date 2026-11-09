import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { addDays, dateOnly, isoDate, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";

export type DashboardRange = "today" | "7" | "30" | "90" | "month" | "custom";

export type DashboardQuery = {
  range?: DashboardRange;
  from?: string;
  to?: string;
};

type DbNumber = bigint | number | string | null | undefined;

type StatsRow = {
  total_clients: DbNumber;
  active_clients: DbNumber;
  frozen_clients: DbNumber;
  inactive_clients: DbNumber;
  total_enquiries: DbNumber;
  open_enquiries: DbNumber;
  collected: DbNumber;
  pending_payments: DbNumber;
  new_clients: DbNumber;
  renewals: DbNumber;
  upgrades: DbNumber;
  checkins: DbNumber;
  expiring: DbNumber;
  appointments: DbNumber;
  classes: DbNumber;
  open_followups: DbNumber;
  birthdays: DbNumber;
  anniversaries: DbNumber;
  live_installs: DbNumber;
  active_pt: DbNumber;
  expired_pt: DbNumber;
  pending_renewals: DbNumber;
  expired_subscriptions: DbNumber;
};

function num(value: DbNumber): number {
  return Number(value ?? 0) || 0;
}

function resolveRange(query: DashboardQuery) {
  const today = todayISO();
  const preset = query.range ?? "today";
  if (preset === "7") return { from: addDays(today, -6), to: today, preset };
  if (preset === "30") return { from: addDays(today, -29), to: today, preset };
  if (preset === "90") return { from: addDays(today, -89), to: today, preset };
  if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today, preset };
  if (preset === "custom") return { from: query.from!, to: query.to!, preset };
  return { from: today, to: today, preset: "today" as const };
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getPage(user: SessionUser, query: DashboardQuery) {
    const branchId = resolveBranchId(user);
    const { from, to, preset } = resolveRange(query);
    const today = todayISO();
    const expiringDays = await this.expiringDays(branchId);
    const stats = await this.stats(branchId, from, to, today, expiringDays);
    const series = await this.series(branchId, from, to);

    const expiring = await this.prisma.subscription.findMany({
      where: {
        branchId,
        status: "active",
        startDate: { lte: dateOnly(today) },
        endDate: { gte: dateOnly(today), lte: dateOnly(addDays(today, expiringDays)) }
      },
      include: { client: true, plan: true },
      orderBy: [{ endDate: "asc" }, { id: "asc" }],
      take: 8
    });
    const followups = await this.prisma.followup.findMany({
      where: { branchId, status: "open" },
      include: { client: true },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      take: 8
    });
    const recentPayments = await this.prisma.payment.findMany({
      where: { branchId },
      include: { client: true },
      orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      take: 6
    });
    const classes = await this.prisma.classSession.findMany({
      where: { batch: { branchId }, date: { gte: dateOnly(today) } },
      include: { batch: true, trainer: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 5
    });

    return {
      from,
      to,
      preset,
      stats,
      series,
      expiring: expiring.map((row) => ({
        id: row.id,
        first_name: row.client.firstName,
        last_name: row.client.lastName,
        phone: row.client.phone,
        plan_name: row.plan.name,
        end_date: isoDate(row.endDate)
      })),
      followups: followups.map((row) => ({
        id: row.id,
        first_name: row.client.firstName,
        last_name: row.client.lastName,
        phone: row.client.phone,
        due_date: isoDate(row.dueDate),
        notes: row.notes
      })),
      recentPayments: recentPayments.map((row) => ({
        id: row.id,
        first_name: row.client.firstName,
        last_name: row.client.lastName,
        amount_paise: row.amountPaise,
        paid_at: isoDate(row.paidAt),
        mode: row.mode
      })),
      classes: classes.map((row) => ({
        id: row.id,
        date: isoDate(row.date),
        start_time: row.startTime,
        batch_name: row.batch.name,
        trainer_name: row.trainer?.name ?? null
      }))
    };
  }

  private async expiringDays(branchId: number): Promise<number> {
    const setting = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "expiring_days" } }
    });
    return Number(setting?.value) || 7;
  }

  private async stats(branchId: number, from: string, to: string, today: string, expiringDays: number) {
    const rows = await this.prisma.$queryRaw<StatsRow[]>`
      SELECT
        (SELECT COUNT(*) FROM clients WHERE branch_id = ${branchId}) AS total_clients,
        (
          SELECT COUNT(DISTINCT s.client_id)
          FROM subscriptions s
          WHERE s.branch_id = ${branchId}
            AND s.status = 'active'
            AND s.start_date <= ${today}::date
            AND s.end_date >= ${today}::date
        ) AS active_clients,
        (
          SELECT COUNT(*)
          FROM (
            SELECT DISTINCT s.client_id
            FROM subscriptions s
            WHERE s.branch_id = ${branchId}
              AND s.status = 'frozen'
              AND s.start_date <= ${today}::date
              AND s.end_date >= ${today}::date
          ) frozen
          WHERE NOT EXISTS (
            SELECT 1
            FROM subscriptions a
            WHERE a.client_id = frozen.client_id
              AND a.branch_id = ${branchId}
              AND a.status = 'active'
              AND a.start_date <= ${today}::date
              AND a.end_date >= ${today}::date
          )
        ) AS frozen_clients,
        (
          SELECT COUNT(*)
          FROM clients c
          WHERE c.branch_id = ${branchId}
            AND c.status <> 'enquiry'
            AND NOT EXISTS (
              SELECT 1
              FROM subscriptions s
              WHERE s.client_id = c.id
                AND s.branch_id = ${branchId}
                AND s.status IN ('active', 'frozen')
                AND s.start_date <= ${today}::date
                AND s.end_date >= ${today}::date
            )
        ) AS inactive_clients,
        (SELECT COUNT(*) FROM enquiries WHERE branch_id = ${branchId}) AS total_enquiries,
        (
          SELECT COUNT(*) FROM enquiries
          WHERE branch_id = ${branchId} AND status = 'open'
        ) AS open_enquiries,
        (
          SELECT COALESCE(SUM(p.amount_paise), 0)
          FROM payments p
          WHERE p.branch_id = ${branchId}
            AND p.status <> 'cancelled'
            AND p.paid_at BETWEEN ${from}::date AND ${to}::date
        ) AS collected,
        (
          SELECT COALESCE(SUM(GREATEST(0,
            s.total_amount_paise
            - COALESCE((SELECT SUM(p.amount_paise) FROM payments p WHERE p.subscription_id = s.id AND p.status <> 'cancelled'), 0)
            - COALESCE((SELECT SUM(w.amount_paise) FROM write_offs w WHERE w.subscription_id = s.id), 0)
          )), 0)
          FROM subscriptions s
          WHERE s.branch_id = ${branchId}
            AND s.status IN ('active', 'frozen')
            AND s.start_date <= ${today}::date
            AND s.end_date >= ${today}::date
        ) AS pending_payments,
        (
          SELECT COUNT(*)
          FROM clients c
          WHERE c.branch_id = ${branchId}
            AND (c.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ) AS new_clients,
        (
          SELECT COUNT(*)
          FROM subscriptions s
          WHERE s.branch_id = ${branchId}
            AND s.previous_subscription_id IS NOT NULL
            AND (s.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ) AS renewals,
        (
          SELECT COUNT(*)
          FROM subscription_events e
          JOIN subscriptions s ON s.id = e.subscription_id
          WHERE s.branch_id = ${branchId}
            AND e.type IN ('upgrade', 'downgrade')
            AND (e.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ) AS upgrades,
        (
          SELECT COUNT(*)
          FROM attendance a
          WHERE a.branch_id = ${branchId}
            AND (a.checkin_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ) AS checkins,
        (
          SELECT COUNT(*)
          FROM subscriptions s
          WHERE s.branch_id = ${branchId}
            AND s.status = 'active'
            AND s.start_date <= ${today}::date
            AND s.end_date BETWEEN ${today}::date AND ${addDays(today, expiringDays)}::date
        ) AS expiring,
        (
          SELECT COUNT(*)
          FROM appointments ap
          WHERE ap.branch_id = ${branchId}
            AND ap.date BETWEEN ${from}::date AND ${to}::date
        ) AS appointments,
        (
          SELECT COUNT(*)
          FROM class_sessions cs
          JOIN batches b ON b.id = cs.batch_id
          WHERE b.branch_id = ${branchId}
            AND cs.date BETWEEN ${from}::date AND ${to}::date
        ) AS classes,
        (
          SELECT COUNT(*)
          FROM followups f
          WHERE f.branch_id = ${branchId}
            AND f.status = 'open'
            AND f.due_date <= ${to}::date
        ) AS open_followups,
        (
          SELECT COUNT(*)
          FROM clients c
          WHERE c.branch_id = ${branchId}
            AND c.dob IS NOT NULL
            AND to_char(c.dob, 'MM-DD') = to_char(${today}::date, 'MM-DD')
        ) AS birthdays,
        (
          SELECT COUNT(*)
          FROM clients c
          WHERE c.branch_id = ${branchId}
            AND to_char((c.created_at AT TIME ZONE 'Asia/Kolkata')::date, 'MM-DD') = to_char(${today}::date, 'MM-DD')
        ) AS anniversaries,
        (
          SELECT COUNT(*) FROM clients
          WHERE branch_id = ${branchId} AND app_installed
        ) AS live_installs,
        (
          SELECT COUNT(*) FROM subscriptions
          WHERE branch_id = ${branchId} AND status = 'active' AND sessions_total > 0
        ) AS active_pt,
        (
          SELECT COUNT(*) FROM subscriptions
          WHERE branch_id = ${branchId} AND status = 'expired' AND sessions_total > 0
        ) AS expired_pt,
        (
          SELECT COUNT(*) FROM subscriptions
          WHERE branch_id = ${branchId}
            AND status = 'expired'
            AND end_date BETWEEN ${addDays(today, -7)}::date AND ${today}::date
        ) AS pending_renewals,
        (
          SELECT COUNT(*) FROM subscriptions
          WHERE branch_id = ${branchId} AND status = 'expired'
        ) AS expired_subscriptions
    `;

    const row = rows[0];
    const collected = num(row?.collected);
    return {
      totalClients: num(row?.total_clients),
      activeClients: num(row?.active_clients),
      frozenClients: num(row?.frozen_clients),
      inactiveClients: num(row?.inactive_clients),
      totalEnquiries: num(row?.total_enquiries),
      openEnquiries: num(row?.open_enquiries),
      todaySale: collected,
      collected,
      pendingPayments: num(row?.pending_payments),
      newClients: num(row?.new_clients),
      renewals: num(row?.renewals),
      upgrades: num(row?.upgrades),
      checkins: num(row?.checkins),
      expiring: num(row?.expiring),
      appointments: num(row?.appointments),
      classes: num(row?.classes),
      openFollowups: num(row?.open_followups),
      birthdays: num(row?.birthdays),
      anniversaries: num(row?.anniversaries),
      liveInstalls: num(row?.live_installs),
      activePt: num(row?.active_pt),
      expiredPt: num(row?.expired_pt),
      pendingRenewals: num(row?.pending_renewals),
      expiredSubscriptions: num(row?.expired_subscriptions),
      expiringDays
    };
  }

  private async series(branchId: number, from: string, to: string) {
    const revenueRows = await this.prisma.$queryRaw<
      Array<{ date: string; amount_paise: DbNumber }>
    >`
      WITH days AS (
        SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
      )
      SELECT days.day::text AS date, COALESCE(SUM(p.amount_paise), 0) AS amount_paise
      FROM days
      LEFT JOIN payments p
        ON p.branch_id = ${branchId}
        AND p.status <> 'cancelled'
        AND p.paid_at = days.day
      GROUP BY days.day
      ORDER BY days.day
    `;
    const checkinRows = await this.prisma.$queryRaw<Array<{ date: string; count: DbNumber }>>`
      WITH days AS (
        SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
      )
      SELECT days.day::text AS date, COUNT(a.id) AS count
      FROM days
      LEFT JOIN attendance a
        ON a.branch_id = ${branchId}
        AND (a.checkin_at AT TIME ZONE 'Asia/Kolkata')::date = days.day
      GROUP BY days.day
      ORDER BY days.day
    `;

    return {
      revenue: revenueRows.map((row) => ({ date: row.date, amount_paise: num(row.amount_paise) })),
      checkins: checkinRows.map((row) => ({ date: row.date, count: num(row.count) }))
    };
  }
}
