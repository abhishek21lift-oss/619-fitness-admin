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
    chip: "bg-emerald-400/15 text-emerald-600 dark:text-emerald-300"
  },
  {
    key: "pendingPayments",
    label: "Pending",
    note: "left to collect",
    icon: Wallet,
    chip: "bg-amber-400/18 text-amber-700 dark:text-amber-300"
  },
  {
    key: "activeClients",
    label: "Active members",
    note: "on the books",
    icon: Users,
    chip: "bg-sky-400/15 text-sky-600 dark:text-sky-300"
  },
  {
    key: "checkins",
    label: "Check-ins",
    note: "in this range",
    icon: Activity,
    chip: "bg-rose-400/15 text-rose-600 dark:text-rose-300"
  }
] as const;

export function StatsCards({ stats }: { stats: DashboardStats }) {
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {metrics.map(({ key, label, note, icon: Icon, chip }) => {
        const money = key === "collected" || key === "pendingPayments";
        const value = money
          ? formatINR(stats[key])
          : stats[key].toLocaleString("en-IN");

        return (
          <div
            key={key}
            className="glass-panel group rounded-3xl px-4 py-4 transition-transform duration-200 hover:-translate-y-0.5 md:px-5 md:py-5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-2xl border border-white/50 shadow-[inset_0_1px_0_rgb(255_255_255_/_0.6)] backdrop-blur-md dark:border-white/10",
                  chip
                )}
              >
                <Icon className="size-4" />
              </span>
              <p className="text-[11px] font-semibold uppercase leading-[13px] tracking-[0.12em] text-muted-foreground">
                {label}
              </p>
            </div>
            <p className="mt-3 truncate text-[clamp(1.5rem,7vw,1.75rem)] font-semibold leading-none tabular-nums tracking-[-0.03em]">
              {value}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </div>
        );
      })}
    </section>
  );
}
