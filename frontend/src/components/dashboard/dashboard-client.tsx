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
import { PageHeader } from "@/components/ios/page-header";
import { SegmentedControl } from "@/components/ios/segmented-control";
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

function BrandHero() {
  return (
    <section className="brand-hero">
      <div className="relative z-10 flex items-center gap-3 px-5 py-5 md:gap-5 md:px-7 md:py-6">
        <span className="text-[36px] font-bold leading-none tracking-[-0.03em] text-white md:text-[44px]">
          619
        </span>{" "}
        <span aria-hidden className="h-7 w-px shrink-0 bg-white/20 md:h-9" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.34em] text-white/75 md:text-[13px]">
          Fitness Studio
        </span>
      </div>
    </section>
  );
}

function PerformanceRail({
  stats,
  range,
  onRangeChange
}: {
  stats: DashboardStats;
  range: string;
  onRangeChange: (value: string) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Performance</h2>
        <div className="w-full md:w-80">
          <SegmentedControl
            label="Date range"
            options={ranges}
            value={range}
            onChange={onRangeChange}
          />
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
      <BrandHero />
      <PageHeader title="Dashboard" subtitle={rangeLabel} />
      {aiToday ? (
        <AiTodayCard initialData={aiToday}>
          {errorBanner}
          {content}
        </AiTodayCard>
      ) : (
        <div className="space-y-6">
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
