"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Printer } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiDownload, apiGet } from "@/lib/api";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import type { ReportColumn, ReportResponse } from "@/lib/types";

function renderCell(column: ReportColumn, value: unknown): ReactNode {
  if (value === null || value === undefined) return "—";
  switch (column.type) {
    case "money":
      return formatINR(Number(value));
    case "date":
      return formatDate(String(value));
    case "datetime":
      return formatDateTime(String(value));
    case "percent":
      return `${value}%`;
    case "badge":
      return <Badge variant="outline">{String(value)}</Badge>;
    default:
      return String(value);
  }
}

function alignClass(column: ReportColumn) {
  return column.type === "money" || column.type === "number" || column.type === "percent"
    ? "text-right tabular-nums"
    : undefined;
}

export function ReportView({ initialData }: { initialData: ReportResponse }) {
  const defaultFrom = initialData.from;
  const defaultTo = initialData.to;

  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState({ from: defaultFrom, to: defaultTo, q: "" });

  const isDefault =
    applied.from === defaultFrom && applied.to === defaultTo && applied.q === "";

  const query = useQuery({
    queryKey: ["report", initialData.slug, applied.from, applied.to, applied.q],
    queryFn: () => {
      const params = new URLSearchParams({ from: applied.from, to: applied.to });
      if (applied.q) params.set("q", applied.q);
      return apiGet<ReportResponse>(`/reports/${initialData.slug}?${params.toString()}`);
    },
    initialData: isDefault ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const data = query.data ?? initialData;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied({ from, to, q: q.trim() });
  }

  function reset() {
    setFrom(defaultFrom);
    setTo(defaultTo);
    setQ("");
    setApplied({ from: defaultFrom, to: defaultTo, q: "" });
  }

  function downloadCsv() {
    const params = new URLSearchParams({
      from: applied.from,
      to: applied.to,
      ...(applied.q ? { q: applied.q } : {})
    });
    apiDownload(
      `/reports/${initialData.slug}/csv?${params.toString()}`,
      `${initialData.slug}.csv`
    ).catch((error: Error) => toast.error(error.message));
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Link
          href="/reports"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground print:hidden"
        >
          <ArrowLeft className="size-4" />
          All reports
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{data.title}</h1>
            <p className="text-sm text-muted-foreground">{data.description}</p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" onClick={downloadCsv}>
              <Download />
              Download CSV
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer />
              Print
            </Button>
          </div>
        </div>
      </div>

      <Card className="print:hidden">
        <CardContent>
          <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="reportFrom">From</Label>
              <Input
                id="reportFrom"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="reportTo">To</Label>
              <Input
                id="reportTo"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
            {data.searchable && (
              <div className="min-w-48 flex-1 space-y-1">
                <Label htmlFor="reportSearch">Search</Label>
                <Input
                  id="reportSearch"
                  type="search"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  placeholder="Member, receipt or phone"
                />
              </div>
            )}
            <Button type="submit" className="print:hidden">
              Apply
            </Button>
            <Button type="button" variant="outline" onClick={reset} className="print:hidden">
              Reset
            </Button>
          </form>
        </CardContent>
      </Card>

      {query.isError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {query.error.message}
        </div>
      )}

      {data.summary.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data.summary.map((item) => (
            <Card key={item.label} size="sm">
              <CardContent>
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="text-xl font-semibold tabular-nums">
                  {item.type === "money" ? formatINR(Number(item.value)) : item.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {data.columns.map((column) => (
                  <TableHead key={column.key} scope="col" className={alignClass(column)}>
                    {column.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={data.columns.length}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No records in this range.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row, index) => (
                  <TableRow key={index}>
                    {data.columns.map((column) => (
                      <TableCell key={column.key} className={alignClass(column)}>
                        {renderCell(column, row[column.key])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
