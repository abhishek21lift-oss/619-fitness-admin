"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { formatDate, formatINR, todayISO } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  Member,
  MembersResponse,
  WalletActivityJson,
  WalletRegisterResponse,
  WalletTransactionJson,
  WalletTransactionType,
  WalletTransactionsResponse
} from "@/lib/types";

const PAGE_SIZE = 25;

type TransactionForm = {
  activityId: string;
  amountPaise: number;
  type: WalletTransactionType;
  date: string;
  notes: string;
};

function newForm(): TransactionForm {
  return { activityId: "none", amountPaise: 0, type: "debit", date: todayISO(), notes: "" };
}

function memberName(member: Member): string {
  return [member.first_name, member.last_name].filter(Boolean).join(" ") || member.code;
}

// Credits and debits read better with an explicit sign than with colour alone.
function signedINR(row: WalletTransactionJson): string {
  return `${row.type === "credit" ? "+" : "-"}${formatINR(row.amount_paise)}`;
}

function TypeBadge({ type }: { type: WalletTransactionType }) {
  return (
    <Badge variant={type === "credit" ? "default" : "secondary"} className="capitalize">
      {type}
    </Badge>
  );
}

export function WalletTransactions({
  initialTransactions,
  activities
}: {
  initialTransactions: WalletTransactionsResponse;
  activities: WalletActivityJson[];
}) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "wallet:write");
  const router = useRouter();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<Member | null>(null);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<TransactionForm>(newForm);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const membersQuery = useQuery({
    queryKey: ["members", "wallet", debouncedSearch],
    queryFn: () =>
      apiGet<MembersResponse>(`/members?q=${encodeURIComponent(debouncedSearch)}&limit=10`),
    enabled: debouncedSearch !== ""
  });

  const registerQuery = useQuery({
    queryKey: ["wallet", "register", selected?.id],
    queryFn: () =>
      apiGet<WalletRegisterResponse>(`/wallet/register?clientId=${selected?.id ?? ""}`),
    enabled: selected !== null
  });

  const transactionsQuery = useQuery({
    queryKey: ["wallet", "transactions", page],
    queryFn: () =>
      apiGet<WalletTransactionsResponse>(`/wallet/transactions?page=${page}&limit=${PAGE_SIZE}`),
    initialData: page === 1 ? initialTransactions : undefined,
    placeholderData: (previous) => previous
  });
  const transactions = transactionsQuery.data ?? initialTransactions;
  const totalPages = Math.max(1, Math.ceil(transactions.total / transactions.limit));

  const addTransaction = useMutation({
    mutationFn: (clientId: number) =>
      apiSend<WalletTransactionJson>("/wallet/transactions", {
        method: "POST",
        csrfToken,
        body: {
          clientId,
          activityId: form.activityId === "none" ? null : Number(form.activityId),
          amountPaise: form.amountPaise,
          type: form.type,
          date: form.date,
          notes: form.notes
        }
      }),
    onSuccess: () => {
      toast.success("Transaction recorded");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      router.refresh();
    }
  });

  function openAdd() {
    setForm(newForm());
    addTransaction.reset();
    setOpen(true);
  }

  function selectMember(member: Member) {
    setSelected(member);
    setSearch("");
    setDebouncedSearch("");
  }

  const queryError = transactionsQuery.error ?? registerQuery.error ?? membersQuery.error;
  const memberResults = membersQuery.data?.rows ?? [];
  const registerRows = registerQuery.data?.rows ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Wallet transactions</h1>
          <p className="text-sm text-muted-foreground">
            Record credits and debits; history is never edited.
          </p>
        </div>
        {canWrite && selected && (
          <Button onClick={openAdd}>
            <Plus />
            Add transaction
          </Button>
        )}
      </div>

      {queryError && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {apiErrorText(queryError)}
        </p>
      )}

      <Card>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="wallet-member-search">Find a member</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="wallet-member-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, code or phone"
                className="pl-8"
                maxLength={100}
              />
            </div>
          </div>

          {selected && (
            <p className="text-sm">
              <span className="font-medium">{memberName(selected)}</span>{" "}
              <span className="text-muted-foreground">({selected.code})</span>
            </p>
          )}

          {debouncedSearch !== "" && (
            <div className="space-y-1">
              <div role="status" aria-live="polite">
                {membersQuery.isFetching && (
                  <p className="text-sm text-muted-foreground">Searching…</p>
                )}
                {!membersQuery.isFetching && memberResults.length === 0 && (
                  <p className="text-sm text-muted-foreground">No members found.</p>
                )}
              </div>
              {memberResults.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => selectMember(member)}
                  className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                >
                  <span className="font-medium">{memberName(member)}</span>
                  <span className="text-muted-foreground">{member.code}</span>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          {!selected ? (
            <p className="text-sm text-muted-foreground">
              Search for a member to open their wallet register.
            </p>
          ) : registerQuery.isError ? (
            <p className="text-sm text-destructive">
              Could not load this member&apos;s register.
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-border px-4 py-3">
                  <p className="text-xs text-muted-foreground">Credit</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {registerQuery.isPending
                      ? "—"
                      : formatINR(registerQuery.data?.credit_paise ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-border px-4 py-3">
                  <p className="text-xs text-muted-foreground">Debit</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {registerQuery.isPending
                      ? "—"
                      : formatINR(registerQuery.data?.debit_paise ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-border px-4 py-3">
                  <p className="text-xs text-muted-foreground">Balance</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {registerQuery.isPending
                      ? "—"
                      : formatINR(registerQuery.data?.balance_paise ?? 0)}
                  </p>
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Activity</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {registerQuery.isPending ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                        Loading this member&apos;s register…
                      </TableCell>
                    </TableRow>
                  ) : registerRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                        No transactions for this member yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    registerRows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>{formatDate(row.date)}</TableCell>
                        <TableCell className="font-medium">{row.activity_name ?? "—"}</TableCell>
                        <TableCell>
                          <TypeBadge type={row.type} />
                        </TableCell>
                        <TableCell className="tabular-nums">{signedINR(row)}</TableCell>
                        <TableCell className="max-w-64 truncate">{row.notes ?? "—"}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody
              className={transactionsQuery.isFetching ? "opacity-60 transition-opacity" : undefined}
            >
              {transactions.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                    No transactions yet.
                  </TableCell>
                </TableRow>
              ) : (
                transactions.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.client_name}</div>
                      <div className="text-xs text-muted-foreground">{row.client_code}</div>
                    </TableCell>
                    <TableCell>{formatDate(row.date)}</TableCell>
                    <TableCell>{row.activity_name ?? "—"}</TableCell>
                    <TableCell>
                      <TypeBadge type={row.type} />
                    </TableCell>
                    <TableCell className="tabular-nums">{signedINR(row)}</TableCell>
                    <TableCell className="max-w-64 truncate">{row.notes ?? "—"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {transactions.total} row{transactions.total === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add transaction</DialogTitle>
            <DialogDescription>
              {selected
                ? `Record a credit or debit for ${memberName(selected)}. Entries cannot be edited later.`
                : "Record a credit or debit. Entries cannot be edited later."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!selected) return;
              addTransaction.mutate(selected.id);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="wallet-transaction-activity">Activity</Label>
              <Select
                value={form.activityId}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, activityId: value }))
                }
              >
                <SelectTrigger
                  id="wallet-transaction-activity"
                  aria-label="Activity"
                  className="w-full"
                >
                  <SelectValue placeholder="Choose an activity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {activities.map((activity) => (
                    <SelectItem key={activity.id} value={String(activity.id)}>
                      {activity.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="wallet-transaction-type">Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, type: value as WalletTransactionType }))
                  }
                >
                  <SelectTrigger
                    id="wallet-transaction-type"
                    aria-label="Type"
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="debit">Debit</SelectItem>
                    <SelectItem value="credit">Credit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="wallet-transaction-amount">Amount</Label>
                <MoneyInput
                  id="wallet-transaction-amount"
                  value={form.amountPaise}
                  onChange={(paise) =>
                    setForm((current) => ({ ...current, amountPaise: paise }))
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wallet-transaction-date">Date</Label>
              <Input
                id="wallet-transaction-date"
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm((current) => ({ ...current, date: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wallet-transaction-notes">Notes</Label>
              <Textarea
                id="wallet-transaction-notes"
                rows={3}
                value={form.notes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, notes: event.target.value }))
                }
                maxLength={2000}
              />
            </div>
            {addTransaction.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(addTransaction.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={addTransaction.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={addTransaction.isPending || !selected || form.amountPaise <= 0}
              >
                {addTransaction.isPending ? "Recording…" : "Record"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
