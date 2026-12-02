"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatChartDate, formatINR } from "@/lib/format";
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

export function RevenueChart({ data }: { data: DashboardResponse["series"]["revenue"] }) {
  const points = data.map((point) => ({ date: point.date, revenue: point.amount_paise / 100 }));

  return (
    <Card className="dashboard-panel gap-0 rounded-[22px] py-0 ring-0 md:rounded-[2rem]">
      <CardHeader className="px-6 pt-6">
        <CardTitle className="text-base font-semibold tracking-tight">Revenue</CardTitle>
        <CardDescription>Collections in the selected range</CardDescription>
      </CardHeader>
      <CardContent className="h-52 px-2 pb-4 md:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5e5ce6" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#5e5ce6" stopOpacity={0.02} />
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
              tickFormatter={(value: number) => `₹${Number(value).toLocaleString("en-IN")}`}
              tickLine={false}
              axisLine={false}
              width={58}
              tick={{ fill: "var(--ios-secondary)", fontSize: 11 }}
            />
            <Tooltip
              formatter={(value) => [formatINR(Number(value) * 100), "Revenue"]}
              labelFormatter={(label) => formatChartDate(String(label))}
              contentStyle={tooltipStyle}
            />
            <Area
              type="monotone"
              dataKey="revenue"
              stroke="#5e5ce6"
              strokeWidth={2.5}
              fill="url(#revenue-fill)"
              dot={points.length === 1 ? { r: 4, fill: "#5e5ce6", strokeWidth: 0 } : false}
              activeDot={{ r: 4, fill: "#5e5ce6", stroke: "#fff", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
