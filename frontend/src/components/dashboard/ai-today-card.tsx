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
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <span className={cn("size-1.5 rounded-full", dot)} />
          {title}
        </h3>
        <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
      </div>
      <ul className="divide-y divide-black/5">{children}</ul>
    </div>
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
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link href={`/members/${id}`} className="text-sm font-medium hover:underline">
          {name}
        </Link>
        <p className="truncate text-xs text-muted-foreground">{meta}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="shrink-0 rounded-full"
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
      <section className="dashboard-hero relative overflow-hidden rounded-[2rem] px-6 py-6 text-white md:py-7">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-16 -top-24 size-56 rounded-full bg-white/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -right-16 size-56 rounded-full bg-[#ff9f0a]/20 blur-3xl"
        />
        <h1 className="relative z-10 text-center text-[clamp(1.5rem,4.5vw,3rem)] font-semibold uppercase leading-none tracking-[-0.04em]">
          619 Fitness Studio
        </h1>
      </section>

      {children}

      {totalOpen > 0 && (
        <section className="dashboard-panel rounded-[2rem] p-6 ring-1 ring-black/5 md:p-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Needs attention</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Open the member or draft the next message.
              </p>
            </div>
            <span className="rounded-full bg-[#fff0f4] px-3 py-1 text-xs font-semibold tabular-nums text-[#c81e4a]">
              {totalOpen} open
            </span>
          </div>

          {hasBuckets && (
            <div className="mt-5 grid gap-x-8 gap-y-6 lg:grid-cols-2">
              {buckets.expiring.length > 0 && (
                <Section title="Expiring soon" count={buckets.expiring.length} dot="bg-[#ff9f0a]">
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
                  dot="bg-[#ff375f]"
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
                  dot="bg-[#af52de]"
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
                  dot="bg-[#0a84ff]"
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
                  dot="bg-[#8e8e93]"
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
            <div className={cn(hasBuckets && "mt-6 border-t border-black/5 pt-5")}>
              <Section title="Tasks" count={tasks.length} dot="bg-[#5e5ce6]">
                {tasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{task.title}</p>
                      {task.body && (
                        <p className="truncate text-xs text-muted-foreground">{task.body}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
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
