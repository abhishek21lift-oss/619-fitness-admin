import { Activity, CalendarClock, ClipboardList, IndianRupee, Users, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import type { DashboardStats } from "@/lib/types";

const cards = [
  { key: "activeClients", label: "Active members", icon: Users, money: false },
  { key: "collected", label: "Collected", icon: IndianRupee, money: true },
  { key: "pendingPayments", label: "Pending payments", icon: Wallet, money: true },
  { key: "checkins", label: "Check-ins", icon: Activity, money: false },
  { key: "expiring", label: "Expiring soon", icon: CalendarClock, money: false },
  { key: "openFollowups", label: "Open follow-ups", icon: ClipboardList, money: false }
] as const;

export function StatsCards({ stats }: { stats: DashboardStats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {cards.map(({ key, label, icon: Icon, money }) => (
        <Card key={key} className="py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold tabular-nums tracking-tight">
                {money ? formatINR(stats[key]) : stats[key].toLocaleString("en-IN")}
              </p>
            </div>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="size-4" />
            </span>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
