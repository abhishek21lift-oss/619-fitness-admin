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
    <section className="ios-group">
      <div className="grid grid-cols-2 gap-px bg-[var(--ios-separator)] md:grid-cols-4">
        {metrics.map(({ key, label, note, icon: Icon, chip }) => {
          const money = key === "collected" || key === "pendingPayments";
          const value = money
            ? formatINR(stats[key])
            : stats[key].toLocaleString("en-IN");

          return (
            <div key={key} className="bg-[var(--ios-surface)] px-4 py-4 md:px-5 md:py-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-[10px]",
                    chip
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <p className="text-[11px] font-medium uppercase leading-[13px] tracking-[0.12em] text-[var(--ios-secondary)]">
                  {label}
                </p>
              </div>
              <p className="mt-2 truncate text-[clamp(1.5rem,7vw,1.75rem)] font-semibold leading-none tabular-nums tracking-[-0.03em]">
                {value}
              </p>
              <p className="mt-1 text-xs text-[var(--ios-secondary)]">{note}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
