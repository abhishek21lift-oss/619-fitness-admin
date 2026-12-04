"use client";

import Link from "next/link";
import { useState } from "react";
import { AiDraftDialog } from "@/components/dashboard/ai-draft-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AiDraftKind, AiTodayResponse } from "@/lib/types";

function Section({
  title,
  count,
  dot,
  children
}: {
  title: string;
  count: number;
  dot: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 px-1">
        <h3 className="flex items-center gap-2 text-[13px] uppercase tracking-[0.02em] text-[var(--ios-secondary)]">
          <span className={cn("size-2 rounded-full", dot)} />
          {title}
        </h3>
        <span className="text-[13px] tabular-nums text-[var(--ios-secondary)]">{count}</span>
      </div>
      <ul className="ios-group divide-y divide-[var(--ios-separator)]">{children}</ul>
    </section>
  );
}

function BucketRow({
  id,
  name,
  meta,
  onDraft
}: {
  id: number;
  name: string;
  meta: string;
  onDraft: () => void;
}) {
  return (
    <li className="ios-row justify-between">
      <div className="min-w-0 flex-1">
        <Link
          href={`/members/${id}`}
          className="block truncate text-[15px] font-medium hover:underline"
        >
          {name}
        </Link>
        <p className="truncate text-[13px] text-[var(--ios-secondary)]">{meta}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="min-h-11 shrink-0 rounded-full"
        onClick={onDraft}
      >
        Draft message
      </Button>
    </li>
  );
}

export function AiTodayCard({
  initialData,
  children
}: {
  initialData: AiTodayResponse;
  children?: React.ReactNode;
}) {
  const { counts, buckets, tasks } = initialData;
  const totalAttention = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const totalOpen = totalAttention + tasks.length;
  const hasBuckets = Object.values(buckets).some((rows) => rows.length > 0);
  const [draft, setDraft] = useState<{
    member: { id: number; name: string };
    defaultKind: AiDraftKind;
  } | null>(null);

  const openDraft = (id: number, name: string, kind: AiDraftKind) =>
    setDraft({ member: { id, name }, defaultKind: kind });

  return (
    <>
      {children}

      {totalOpen > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 px-1">
            <div>
              <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Needs attention</h2>
              <p className="mt-0.5 text-[13px] text-[var(--ios-secondary)]">
                Open the member or draft the next message.
              </p>
            </div>
            <span className="rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-xs font-semibold tabular-nums text-rose-600 backdrop-blur-md dark:text-rose-300">
              {totalOpen} open
            </span>
          </div>

          {hasBuckets && (
            <div className="grid gap-5 lg:grid-cols-2">
              {buckets.expiring.length > 0 && (
                <Section title="Expiring soon" count={buckets.expiring.length} dot="bg-amber-400">
                  {buckets.expiring.map((row) => (
                    <BucketRow
                      key={row.client_id}
                      id={row.client_id}
                      name={row.name}
                      meta={`${row.plan_name} · ends ${formatDate(row.end_date)} · ${row.days_left} days left`}
                      onDraft={() => openDraft(row.client_id, row.name, "renewal")}
                    />
                  ))}
                </Section>
              )}
  
              {buckets.overdue_balance.length > 0 && (
                <Section
                  title="Overdue balances"
                  count={buckets.overdue_balance.length}
                  dot="bg-rose-500"
                >
                  {buckets.overdue_balance.map((row) => (
                    <BucketRow
                      key={row.client_id}
                      id={row.client_id}
                      name={row.name}
                      meta={`${row.plan_name} · ${formatINR(row.balance_paise)} due${
                        row.due_date ? ` · ${formatDate(row.due_date)}` : ""
                      }`}
                      onDraft={() => openDraft(row.client_id, row.name, "payment")}
                    />
                  ))}
                </Section>
              )}
  
              {buckets.followups_due.length > 0 && (
                <Section
                  title="Follow-ups due"
                  count={buckets.followups_due.length}
                  dot="bg-fuchsia-500"
                >
                  {buckets.followups_due.map((row) => (
                    <BucketRow
                      key={row.followup_id}
                      id={row.client_id}
                      name={row.name}
                      meta={`${row.type} · due ${formatDate(row.due_date)}`}
                      onDraft={() => openDraft(row.client_id, row.name, "winback")}
                    />
                  ))}
                </Section>
              )}
  
              {buckets.unanswered_enquiries.length > 0 && (
                <Section
                  title="Unanswered enquiries"
                  count={buckets.unanswered_enquiries.length}
                  dot="bg-sky-500"
                >
                  {buckets.unanswered_enquiries.map((row) => (
                    <BucketRow
                      key={row.enquiry_id}
                      id={row.client_id}
                      name={row.name}
                      meta={`Enquiry · ${formatDate(row.date)}`}
                      onDraft={() => openDraft(row.client_id, row.name, "winback")}
                    />
                  ))}
                </Section>
              )}
  
              {buckets.inactive_members.length > 0 && (
                <Section
                  title="Inactive members"
                  count={buckets.inactive_members.length}
                  dot="bg-slate-400"
                >
                  {buckets.inactive_members.map((row) => (
                    <BucketRow
                      key={row.client_id}
                      id={row.client_id}
                      name={row.name}
                      meta={`${row.plan_name} · started ${formatDate(row.start_date)} · last visit ${
                        row.last_attendance ? formatDate(row.last_attendance) : "never"
                      }`}
                      onDraft={() => openDraft(row.client_id, row.name, "winback")}
                    />
                  ))}
                </Section>
              )}
            </div>
          )}

          {tasks.length > 0 && (
            <div>
              <Section title="Tasks" count={tasks.length} dot="bg-violet-500">
                {tasks.map((task) => (
                  <li key={task.id} className="ios-row justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium">{task.title}</p>
                      {task.body && (
                        <p className="truncate text-[13px] text-[var(--ios-secondary)]">
                          {task.body}
                        </p>
                      )}
                      <p className="text-[13px] text-[var(--ios-secondary)]">
                        {task.due_date ? `Due ${formatDate(task.due_date)}` : "No due date"}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0 rounded-full capitalize">
                      {task.kind.replace(/_/g, " ")}
                    </Badge>
                  </li>
                ))}
              </Section>
            </div>
          )}
        </section>
      )}

      <AiDraftDialog
        key={draft?.member.id ?? "closed"}
        member={draft?.member ?? null}
        defaultKind={draft?.defaultKind ?? "renewal"}
        onClose={() => setDraft(null)}
      />
    </>
  );
}
