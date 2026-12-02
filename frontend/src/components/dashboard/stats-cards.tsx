import { Activity, IndianRupee, Users, Wallet } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardStats } from "@/lib/types";

const metrics = [
  {
    key: "collected",
    label: "Collected",
    note: "in this range",
    icon: IndianRupee,
    chip: "bg-[#e8f8ee] text-[#0a7d32]"
  },
  {
    key: "pendingPayments",
    label: "Pending",
    note: "left to collect",
    icon: Wallet,
    chip: "bg-[#fff4e5] text-[#b25e00]"
  },
  {
    key: "activeClients",
    label: "Active members",
    note: "on the books",
    icon: Users,
    chip: "bg-[#e8f2ff] text-[#0a6ed1]"
  },
  {
    key: "checkins",
    label: "Check-ins",
    note: "in this range",
    icon: Activity,
    chip: "bg-[#fff0f4] text-[#c81e4a]"
  }
] as const;

export function StatsCards({ stats }: { stats: DashboardStats }) {
  return (
    <section className="dashboard-panel overflow-hidden rounded-[2rem] ring-1 ring-black/5">
      <div className="grid grid-cols-2 gap-px bg-black/5 sm:grid-cols-4">
        {metrics.map(({ key, label, note, icon: Icon, chip }) => {
          const money = key === "collected" || key === "pendingPayments";
          const value = money
            ? formatINR(stats[key])
            : stats[key].toLocaleString("en-IN");

          return (
            <div key={key} className="flex items-start gap-3 bg-white px-5 py-5">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-2xl",
                  chip
                )}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {label}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-[-0.03em]">
                  {value}
                </p>
                <p className="text-xs text-muted-foreground">{note}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
