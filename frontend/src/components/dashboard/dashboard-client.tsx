"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiTodayCard } from "@/components/dashboard/ai-today-card";
import { CheckinsChart } from "@/components/dashboard/checkins-chart";
import { RecentLists } from "@/components/dashboard/recent-lists";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { StatsCards } from "@/components/dashboard/stats-cards";
import { apiGet } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { AiTodayResponse, DashboardResponse } from "@/lib/types";

const ranges = [
  { value: "today", label: "Today" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" }
];

export function DashboardClient({
  initialData,
  aiToday,
  canBrief
}: {
  initialData: DashboardResponse;
  aiToday: AiTodayResponse | null;
  canBrief: boolean;
}) {
  const [range, setRange] = useState("today");
  const query = useQuery({
    queryKey: ["dashboard", range],
    queryFn: () => apiGet<DashboardResponse>(`/dashboard?range=${range}`),
    initialData: range === "today" ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const data = query.data ?? initialData;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(data.from)} – {formatDate(data.to)}
          </p>
        </div>
        <Tabs value={range} onValueChange={setRange}>
          <TabsList>
            {ranges.map((option) => (
              <TabsTrigger key={option.value} value={option.value}>
                {option.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {aiToday && <AiTodayCard initialData={aiToday} canBrief={canBrief} />}

      {query.isError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span>{query.error.message}</span>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {query.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : (
        <div className={query.isFetching ? "space-y-6 opacity-60 transition-opacity" : "space-y-6"}>
          <StatsCards stats={data.stats} />
          <div className="grid gap-4 lg:grid-cols-2">
            <RevenueChart data={data.series.revenue} />
            <CheckinsChart data={data.series.checkins} />
          </div>
          <RecentLists
            expiring={data.expiring}
            followups={data.followups}
            recentPayments={data.recentPayments}
          />
        </div>
      )}
    </div>
  );
}
