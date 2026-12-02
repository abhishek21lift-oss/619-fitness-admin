"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AiTodayCard } from "@/components/dashboard/ai-today-card";
import { CheckinsChart } from "@/components/dashboard/checkins-chart";
import { RecentLists } from "@/components/dashboard/recent-lists";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { StatsCards } from "@/components/dashboard/stats-cards";
import { apiGet } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AiTodayResponse, DashboardResponse, DashboardStats } from "@/lib/types";

const ranges = [
  { value: "today", label: "Today" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" }
];

function PerformanceRail({
  stats,
  range,
  rangeLabel,
  onRangeChange
}: {
  stats: DashboardStats;
  range: string;
  rangeLabel: string;
  onRangeChange: (value: string) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Performance</h2>
          <p className="text-xs text-muted-foreground">{rangeLabel}</p>
        </div>
        <div
          role="group"
          aria-label="Date range"
          className="flex h-9 items-center rounded-full bg-black/[0.05] p-1"
        >
          {ranges.map((option) => {
            const active = range === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onRangeChange(option.value)}
                aria-pressed={active}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <StatsCards stats={stats} />
    </section>
  );
}

export function DashboardClient({
  initialData,
  aiToday
}: {
  initialData: DashboardResponse;
  aiToday: AiTodayResponse | null;
}) {
  const [range, setRange] = useState("today");
  const query = useQuery({
    queryKey: ["dashboard", range],
    queryFn: () => apiGet<DashboardResponse>(`/dashboard?range=${range}`),
    initialData: range === "today" ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const data = query.data ?? initialData;
  const rangeLabel =
    data.from === data.to
      ? formatDate(data.from)
      : `${formatDate(data.from)} – ${formatDate(data.to)}`;

  const content = query.isPending ? (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-72 rounded-[2rem] lg:col-span-3" />
        <Skeleton className="h-72 rounded-[2rem] lg:col-span-2" />
      </div>
    </div>
  ) : (
    <div
      className={cn(
        "space-y-6",
        query.isFetching && "opacity-60 transition-opacity"
      )}
    >
      <PerformanceRail
        stats={data.stats}
        range={range}
        rangeLabel={rangeLabel}
        onRangeChange={setRange}
      />
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <RevenueChart data={data.series.revenue} />
        </div>
        <div className="lg:col-span-2">
          <CheckinsChart data={data.series.checkins} />
        </div>
      </div>
    </div>
  );

  const errorBanner = query.isError ? (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#ff375f]/20 bg-[#fff0f4] px-4 py-3 text-sm text-[#a4133c]">
      <span>{query.error.message}</span>
      <Button
        variant="outline"
        size="sm"
        className="rounded-full"
        onClick={() => query.refetch()}
      >
        Retry
      </Button>
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      {aiToday ? (
        <AiTodayCard initialData={aiToday}>
          {errorBanner}
          {content}
        </AiTodayCard>
      ) : (
        <div className="space-y-6">
          <h1 className="text-3xl font-semibold tracking-[-0.03em]">Dashboard</h1>
          {errorBanner}
          {content}
        </div>
      )}

      {!query.isPending && (
        <RecentLists
          expiring={data.expiring}
          followups={data.followups}
          recentPayments={data.recentPayments}
        />
      )}
    </div>
  );
}
