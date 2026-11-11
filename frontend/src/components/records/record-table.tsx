"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";

export type RecordField = {
  name: string;
  label: string;
  type: "text" | "textarea" | "list" | "date" | "number" | "select" | "checkbox";
  rowKey?: string;
  required?: boolean;
  options?: string[];
  defaultValue?: string | number | boolean;
};

export type RecordColumn = {
  key: string;
  label: string;
  type?: "date" | "boolean" | "badge";
};

export type RecordRow = Record<string, unknown>;

export type RecordListResponse = {
  rows: RecordRow[];
  total: number;
  page: number;
  limit: number;
};

type FormValue = string | boolean;

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

function defaultsFor(fields: RecordField[]): Record<string, FormValue> {
  const values: Record<string, FormValue> = {};
  for (const field of fields) {
    values[field.name] =
      field.type === "checkbox"
        ? Boolean(field.defaultValue ?? false)
        : String(field.defaultValue ?? "");
  }
  return values;
}

function valuesFor(row: RecordRow, fields: RecordField[]): Record<string, FormValue> {
  const values: Record<string, FormValue> = {};
  for (const field of fields) {
    const raw = row[field.rowKey ?? field.name];
    values[field.name] =
      field.type === "checkbox"
        ? Boolean(raw)
        : field.type === "list"
          ? Array.isArray(raw)
            ? raw.join("\n")
            : ""
          : raw == null
            ? ""
            : String(raw);
  }
  return values;
}

export function RecordTable({
  endpoint,
  title,
  singular,
  columns,
  fields,
  searchPlaceholder,
  initialData,
  listQuery,
  createDefaults,
  writePermission = "facility:write"
}: {
  endpoint: string;
  title: string;
  singular: string;
  columns: RecordColumn[];
  fields: RecordField[];
  searchPlaceholder?: string;
  initialData: RecordListResponse;
  listQuery?: Record<string, string>;
  createDefaults?: Record<string, unknown>;
  writePermission?: string;
}) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, writePermission);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecordRow | null>(null);
  const [deleting, setDeleting] = useState<RecordRow | null>(null);
  const [form, setForm] = useState<Record<string, FormValue>>(() => defaultsFor(fields));

  const query = useQuery({
    queryKey: ["records", endpoint, listQuery, page, appliedQ],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: "25",
        ...(listQuery ?? {})
      });
      if (appliedQ) params.set("q", appliedQ);
      return apiGet<RecordListResponse>(`${endpoint}?${params.toString()}`);
    },
    initialData: page === 1 && appliedQ === "" ? initialData : undefined,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;
  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));

  function openCreate() {
    setEditing(null);
    setForm(defaultsFor(fields));
    setOpen(true);
  }

  function openEdit(row: RecordRow) {
    setEditing(row);
    setForm(valuesFor(row, fields));
    setOpen(true);
  }

  function buildValues() {
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = form[field.name];
      if (field.type === "checkbox") values[field.name] = Boolean(raw);
      else if (field.type === "number") values[field.name] = Number(raw) || 0;
      else if (field.type === "list") {
        values[field.name] = String(raw ?? "")
          .split("\n")
          .map((value) => value.trim())
          .filter(Boolean);
      } else values[field.name] = String(raw ?? "");
    }
    return values;
  }

  const save = useMutation({
    mutationFn: () => {
      const values = buildValues();
      if (editing) {
        return apiSend(`${endpoint}/${editing.id}`, {
          method: "PATCH",
          csrfToken,
          body: values
        });
      }
      return apiSend(endpoint, {
        csrfToken,
        body: { ...(createDefaults ?? {}), ...values }
      });
    },
    onSuccess: () => {
      toast.success(`${singular} saved`);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["records", endpoint] });
      router.refresh();
    }
  });

  const remove = useMutation({
    mutationFn: () =>
      apiSend(`${endpoint}/${deleting?.id}`, { method: "DELETE", csrfToken }),
    onSuccess: () => {
      toast.success(`${singular} deleted`);
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: ["records", endpoint] });
      router.refresh();
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">Manage {title.toLowerCase()} for this branch.</p>
        </div>
        {canWrite && (
          <Button onClick={openCreate}>
            <Plus />
            New {singular.toLowerCase()}
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setAppliedQ(search.trim());
            }}
          >
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={searchPlaceholder ?? `Search ${title.toLowerCase()}`}
              className="max-w-sm"
              maxLength={100}
            />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((column) => (
                  <TableHead key={column.key}>{column.label}</TableHead>
                ))}
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + (canWrite ? 1 : 0)}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No {title.toLowerCase()} yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => (
                  <TableRow key={String(row.id)}>
                    {columns.map((column) => (
                      <TableCell key={column.key}>{renderCell(row, column)}</TableCell>
                    ))}
                    {canWrite && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${singular.toLowerCase()}`}
                            onClick={() => openEdit(row)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${singular.toLowerCase()}`}
                            onClick={() => setDeleting(row)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {data.total} row{data.total === 1 ? "" : "s"}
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
            <DialogTitle>
              {editing ? `Edit ${singular.toLowerCase()}` : `New ${singular.toLowerCase()}`}
            </DialogTitle>
            <DialogDescription>
              {editing ? "Update this record." : `Add a ${singular.toLowerCase()} for this branch.`}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            {fields.map((field) => (
              <div key={field.name} className="space-y-2">
                {field.type !== "checkbox" && (
                  <Label htmlFor={`record-${field.name}`}>{field.label}</Label>
                )}
                {field.type === "textarea" || field.type === "list" ? (
                  <Textarea
                    id={`record-${field.name}`}
                    value={String(form[field.name] ?? "")}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, [field.name]: event.target.value }))
                    }
                    rows={3}
                    required={field.required}
                  />
                ) : field.type === "select" ? (
                  <Select
                    value={String(form[field.name] ?? "")}
                    onValueChange={(value) =>
                      setForm((current) => ({ ...current, [field.name]: value }))
                    }
                  >
                    <SelectTrigger id={`record-${field.name}`} className="w-full">
                      <SelectValue placeholder="Choose an option" />
                    </SelectTrigger>
                    <SelectContent>
                      {(field.options ?? []).map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : field.type === "checkbox" ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={Boolean(form[field.name])}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          [field.name]: event.target.checked
                        }))
                      }
                    />
                    {field.label}
                  </label>
                ) : (
                  <Input
                    id={`record-${field.name}`}
                    type={field.type}
                    value={String(form[field.name] ?? "")}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, [field.name]: event.target.value }))
                    }
                    required={field.required}
                  />
                )}
              </div>
            ))}
            {save.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errorMessage(save.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={save.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(next) => !next && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {singular.toLowerCase()}?</DialogTitle>
            <DialogDescription>This cannot be undone.</DialogDescription>
          </DialogHeader>
          {remove.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMessage(remove.error)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={remove.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function renderCell(row: RecordRow, column: RecordColumn) {
  const value = row[column.key];
  if (column.type === "boolean") return value ? "Yes" : "No";
  if (column.type === "date") return formatDate(value == null ? null : String(value));
  if (column.type === "badge") {
    return value == null || value === "" ? "—" : <Badge variant="outline">{String(value)}</Badge>;
  }
  return value == null || value === "" ? "—" : String(value);
}
