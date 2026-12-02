"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatChartDate } from "@/lib/format";
import type { DashboardResponse } from "@/lib/types";

const tooltipStyle = {
  background: "var(--ios-elevated)",
  border: "1px solid var(--ios-separator)",
  borderRadius: 12,
  boxShadow: "0 12px 40px -12px rgba(16, 24, 40, 0.24)",
  color: "var(--ios-label)",
  fontSize: "12px",
  padding: "10px 12px"
};

export function CheckinsChart({ data }: { data: DashboardResponse["series"]["checkins"] }) {
  return (
    <Card className="dashboard-panel gap-0 rounded-[22px] py-0 ring-0 md:rounded-[2rem]">
      <CardHeader className="px-6 pt-6">
        <CardTitle className="text-base font-semibold tracking-tight">Check-ins</CardTitle>
        <CardDescription>Member visits per day</CardDescription>
      </CardHeader>
      <CardContent className="h-52 px-2 pb-4 md:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="checkins-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ff375f" />
                <stop offset="100%" stopColor="#ff9f0a" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="0" stroke="var(--ios-separator)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) => formatChartDate(value)}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
              tick={{ fill: "var(--ios-secondary)", fontSize: 11 }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={28}
              tick={{ fill: "var(--ios-secondary)", fontSize: 11 }}
            />
            <Tooltip
              formatter={(value) => [String(value), "Check-ins"]}
              labelFormatter={(label) => formatChartDate(String(label))}
              contentStyle={tooltipStyle}
              cursor={{ fill: "rgba(255, 55, 95, 0.06)" }}
            />
            <Bar
              dataKey="count"
              fill="url(#checkins-fill)"
              radius={[6, 6, 0, 0]}
              maxBarSize={24}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
