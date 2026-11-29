"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AiDraftDialog } from "@/components/dashboard/ai-draft-dialog";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiErrorText, apiStream } from "@/lib/api";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import type { AiBriefingEvent, AiDraftKind, AiTodayResponse } from "@/lib/types";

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
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <div>
        <Link href={`/members/${id}`} className="text-sm font-medium hover:underline">
          {name}
        </Link>
        <p className="text-xs text-muted-foreground">{meta}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onDraft}>
        Draft message
      </Button>
    </li>
  );
}

export function AiTodayCard({
  initialData,
  canBrief
}: {
  initialData: AiTodayResponse;
  canBrief: boolean;
}) {
  const { csrfToken } = useSession();
  const { counts, buckets, tasks } = initialData;
  const empty = Object.values(counts).every((count) => count === 0) && tasks.length === 0;

  const [text, setText] = useState(initialData.briefing?.text ?? "");
  const [generatedAt, setGeneratedAt] = useState<string | null>(
    initialData.briefing?.generated_at ?? null
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const [draft, setDraft] = useState<{
    member: { id: number; name: string };
    defaultKind: AiDraftKind;
  } | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function generate(refresh: boolean) {
    if (generating) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setGenerating(true);
    setError(null);
    setGeneratedAt(null);
    let streamed = "";
    let finished = false;
    try {
      for await (const event of apiStream<AiBriefingEvent>("/ai/briefing", {
        body: { refresh },
        csrfToken,
        signal: controller.signal
      })) {
        if (event.type === "delta") {
          streamed += event.text;
          setText(streamed);
        } else if (event.type === "done") {
          finished = true;
          setGeneratedAt(new Date().toISOString());
          break;
        } else {
          finished = true;
          setError(event.message);
          break;
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError(apiErrorText(err));
    } finally {
      if (!finished && !controller.signal.aborted) {
        setError((current) => current ?? "The briefing ended unexpectedly.");
      }
      setGenerating(false);
    }
  }

  const openDraft = (id: number, name: string, kind: AiDraftKind) =>
    setDraft({ member: { id, name }, defaultKind: kind });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-baseline gap-2">
          <CardTitle>Today</CardTitle>
          <p className="text-sm text-muted-foreground">{formatDate(initialData.date)}</p>
        </div>
        {canBrief && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void generate(Boolean(initialData.briefing || text))}
            disabled={generating}
          >
            {generating
              ? "Generating…"
              : initialData.briefing || text
                ? "Regenerate"
                : "Generate"}
          </Button>
        )}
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

        {(text || generating || error) && (
          <div className="rounded-lg border bg-muted/40 p-4" aria-live="polite">
            {generating && !text && (
              <p className="text-sm text-muted-foreground">Writing briefing…</p>
            )}
            {text && <p className="whitespace-pre-wrap text-sm">{text}</p>}
            {generatedAt && (
              <p className="mt-2 text-xs text-muted-foreground">
                Generated {formatDateTime(generatedAt)}
              </p>
            )}
            {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          </div>
        )}

        {buckets.expiring.length > 0 && (
          <Section title="Expiring soon">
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
          <Section title="Overdue balances">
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
          <Section title="Follow-ups due">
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
          <Section title="Unanswered enquiries">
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
          <Section title="Inactive members">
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

        {tasks.length > 0 && (
          <Section title="Tasks">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <p className="text-sm font-medium">{task.title}</p>
                  {task.body && (
                    <p className="line-clamp-1 text-xs text-muted-foreground">{task.body}</p>
                  )}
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

      <AiDraftDialog
        key={draft?.member.id ?? "closed"}
        member={draft?.member ?? null}
        defaultKind={draft?.defaultKind ?? "renewal"}
        onClose={() => setDraft(null)}
      />
    </Card>
  );
}
