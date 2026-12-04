import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardResponse } from "@/lib/types";

function fullName(first: string, last: string | null) {
  return [first, last].filter(Boolean).join(" ");
}

function ListHeader({
  dot,
  title,
  description,
  count
}: {
  dot: string;
  title: string;
  description: string;
  count: number;
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", dot)} />
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <span className="rounded-full border border-glass-border bg-white/35 px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground backdrop-blur-md dark:bg-white/8">
        {count}
      </span>
    </div>
  );
}

function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="h-16 text-center text-sm text-muted-foreground">
        {children}
      </TableCell>
    </TableRow>
  );
}

const headClass = "h-8 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground";
const rowClass = "border-white/30 hover:bg-white/25 dark:border-white/8 dark:hover:bg-white/5";
const cellClass = "py-2.5";

export function RecentLists({
  expiring,
  followups,
  recentPayments
}: Pick<DashboardResponse, "expiring" | "followups" | "recentPayments">) {
  return (
    <>
      <div className="space-y-5 md:hidden">
        <ListSection title="Expiring soon">
          {expiring.length === 0 && (
            <ListEmpty>No memberships ending this week.</ListEmpty>
          )}
          {expiring.map((row) => (
            <ListRow
              key={row.id}
              href={`/members/${row.id}`}
              title={fullName(row.first_name, row.last_name)}
              subtitle={`${row.plan_name} · ends ${formatDate(row.end_date)}`}
            />
          ))}
        </ListSection>

        <ListSection title="Open follow-ups">
          {followups.length === 0 && <ListEmpty>No follow-ups waiting.</ListEmpty>}
          {followups.map((row) => (
            <ListRow
              key={row.id}
              title={fullName(row.first_name, row.last_name)}
              subtitle={`${row.phone} · due ${formatDate(row.due_date)}`}
            />
          ))}
        </ListSection>

        <ListSection title="Recent payments">
          {recentPayments.length === 0 && (
            <ListEmpty>No payments collected yet.</ListEmpty>
          )}
          {recentPayments.map((row) => (
            <ListRow
              key={row.id}
              href={`/billing/receipts/${row.id}`}
              title={fullName(row.first_name, row.last_name)}
              subtitle={`${formatDate(row.paid_at)}${row.mode ? ` · ${row.mode}` : ""}`}
              trailing={
                <span className="text-[15px] font-semibold tabular-nums">
                  {formatINR(row.amount_paise)}
                </span>
              }
            />
          ))}
        </ListSection>
      </div>

      <section className="glass-panel hidden rounded-3xl p-6 md:block md:p-8">
        <div className="grid gap-8 divide-y divide-black/5 xl:grid-cols-3 xl:divide-x xl:divide-y-0">
        <div className="xl:pr-8">
          <ListHeader
            dot="bg-amber-400"
            title="Expiring soon"
            description="Memberships ending this week"
            count={expiring.length}
          />
          <Table>
            <TableHeader>
              <TableRow className="border-white/30 hover:bg-transparent dark:border-white/8">
                <TableHead className={headClass}>Member</TableHead>
                <TableHead className={headClass}>Plan</TableHead>
                <TableHead className={cn(headClass, "text-right")}>Ends</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expiring.length === 0 && (
                <EmptyRow colSpan={3}>No memberships ending this week.</EmptyRow>
              )}
              {expiring.map((row) => (
                <TableRow key={row.id} className={rowClass}>
                  <TableCell className={cn(cellClass, "font-medium")}>
                    {fullName(row.first_name, row.last_name)}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-muted-foreground")}>
                    {row.plan_name}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-right text-muted-foreground")}>
                    {formatDate(row.end_date)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="pt-8 xl:px-8 xl:pt-0">
          <ListHeader
            dot="bg-violet-500"
            title="Open follow-ups"
            description="Calls waiting on the front desk"
            count={followups.length}
          />
          <Table>
            <TableHeader>
              <TableRow className="border-white/30 hover:bg-transparent dark:border-white/8">
                <TableHead className={headClass}>Member</TableHead>
                <TableHead className={headClass}>Phone</TableHead>
                <TableHead className={cn(headClass, "text-right")}>Due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {followups.length === 0 && (
                <EmptyRow colSpan={3}>No follow-ups waiting.</EmptyRow>
              )}
              {followups.map((row) => (
                <TableRow key={row.id} className={rowClass}>
                  <TableCell className={cn(cellClass, "font-medium")}>
                    {fullName(row.first_name, row.last_name)}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-muted-foreground")}>
                    {row.phone}
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-right text-muted-foreground")}>
                    {formatDate(row.due_date)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="pt-8 xl:pl-8 xl:pt-0">
          <ListHeader
            dot="bg-emerald-400"
            title="Recent payments"
            description="Latest collections"
            count={recentPayments.length}
          />
          <Table>
            <TableHeader>
              <TableRow className="border-white/30 hover:bg-transparent dark:border-white/8">
                <TableHead className={headClass}>Member</TableHead>
                <TableHead className={cn(headClass, "text-right")}>Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentPayments.length === 0 && (
                <EmptyRow colSpan={2}>No payments collected yet.</EmptyRow>
              )}
              {recentPayments.map((row) => (
                <TableRow key={row.id} className={rowClass}>
                  <TableCell className={cn(cellClass, "font-medium")}>
                    {fullName(row.first_name, row.last_name)}
                    <p className="text-xs font-normal text-muted-foreground">
                      {formatDate(row.paid_at)}
                    </p>
                  </TableCell>
                  <TableCell className={cn(cellClass, "text-right tabular-nums")}>
                    {formatINR(row.amount_paise)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        </div>
      </section>
    </>
  );
}
