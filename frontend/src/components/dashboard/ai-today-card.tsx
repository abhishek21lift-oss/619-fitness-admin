"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatINR } from "@/lib/format";
import type { AiTodayResponse } from "@/lib/types";

const tiles = [
  { key: "expiring", label: "Expiring soon" },
  { key: "overdue_balance", label: "Overdue balances" },
  { key: "followups_due", label: "Follow-ups due" },
  { key: "unanswered_enquiries", label: "Unanswered enquiries" },
  { key: "inactive_members", label: "Inactive members" }
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="divide-y rounded-lg border">{children}</ul>
    </div>
  );
}

export function AiTodayCard({ initialData }: { initialData: AiTodayResponse }) {
  const { counts, buckets, tasks, briefing } = initialData;
  const empty = Object.values(counts).every((count) => count === 0) && tasks.length === 0;

  return (
    <Card>
      <CardHeader className="flex-row items-baseline justify-between">
        <CardTitle>Today</CardTitle>
        <p className="text-sm text-muted-foreground">{formatDate(initialData.date)}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {tiles.map(({ key, label }) => (
            <div key={key} className="rounded-lg border px-3 py-2">
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold tabular-nums tracking-tight">{counts[key]}</p>
            </div>
          ))}
        </div>

        {empty && <p className="text-sm text-muted-foreground">Nothing needs attention today.</p>}

        {briefing && (
          <div className="rounded-lg border bg-muted/40 p-4" aria-live="polite">
            <p className="whitespace-pre-wrap text-sm">{briefing.text}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Generated {formatDate(briefing.generated_at)}
            </p>
          </div>
        )}

        {buckets.expiring.length > 0 && (
          <Section title="Expiring soon">
            {buckets.expiring.map((row) => (
              <li key={row.client_id} className="px-3 py-2">
                <Link href={`/members/${row.client_id}`} className="text-sm font-medium hover:underline">
                  {row.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {row.plan_name} · ends {formatDate(row.end_date)} · {row.days_left} days left
                </p>
              </li>
            ))}
          </Section>
        )}

        {buckets.overdue_balance.length > 0 && (
          <Section title="Overdue balances">
            {buckets.overdue_balance.map((row) => (
              <li key={row.client_id} className="px-3 py-2">
                <Link href={`/members/${row.client_id}`} className="text-sm font-medium hover:underline">
                  {row.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {row.plan_name} · {formatINR(row.balance_paise)} due
                  {row.due_date ? ` · ${formatDate(row.due_date)}` : ""}
                </p>
              </li>
            ))}
          </Section>
        )}

        {buckets.followups_due.length > 0 && (
          <Section title="Follow-ups due">
            {buckets.followups_due.map((row) => (
              <li key={row.followup_id} className="px-3 py-2">
                <Link href={`/members/${row.client_id}`} className="text-sm font-medium hover:underline">
                  {row.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {row.type} · due {formatDate(row.due_date)}
                </p>
              </li>
            ))}
          </Section>
        )}

        {buckets.unanswered_enquiries.length > 0 && (
          <Section title="Unanswered enquiries">
            {buckets.unanswered_enquiries.map((row) => (
              <li key={row.enquiry_id} className="px-3 py-2">
                <Link href={`/members/${row.client_id}`} className="text-sm font-medium hover:underline">
                  {row.name}
                </Link>
                <p className="text-xs text-muted-foreground">Enquiry · {formatDate(row.date)}</p>
              </li>
            ))}
          </Section>
        )}

        {buckets.inactive_members.length > 0 && (
          <Section title="Inactive members">
            {buckets.inactive_members.map((row) => (
              <li key={row.client_id} className="px-3 py-2">
                <Link href={`/members/${row.client_id}`} className="text-sm font-medium hover:underline">
                  {row.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {row.plan_name} · started {formatDate(row.start_date)} · last visit{" "}
                  {row.last_attendance ? formatDate(row.last_attendance) : "never"}
                </p>
              </li>
            ))}
          </Section>
        )}

        {tasks.length > 0 && (
          <Section title="Tasks">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <p className="text-sm font-medium">{task.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {task.due_date ? `Due ${formatDate(task.due_date)}` : "No due date"}
                  </p>
                </div>
                <Badge variant="secondary">{task.kind}</Badge>
              </li>
            ))}
          </Section>
        )}
      </CardContent>
    </Card>
  );
}
