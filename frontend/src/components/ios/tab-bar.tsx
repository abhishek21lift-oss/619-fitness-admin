"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck,
  CreditCard,
  LayoutDashboard,
  MoreHorizontal,
  Users
} from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/members", label: "Members", icon: Users },
  { href: "/billing", label: "Payments", icon: CreditCard },
  { href: "/attendance", label: "Check-ins", icon: CalendarCheck },
  { href: "/more", label: "More", icon: MoreHorizontal }
];

export function TabBar() {
  const pathname = usePathname();
  const activeHref =
    tabs.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`))?.href ??
    "/more";

  return (
    <nav aria-label="Primary" className="ios-tabbar md:hidden print:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1.5 py-1">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === activeHref;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
                active ? "text-[var(--ios-tint)]" : "text-[var(--ios-secondary)]"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-11 items-center justify-center rounded-full transition-all",
                  active &&
                    "bg-[linear-gradient(135deg,rgb(91_77_240_/_0.16),rgb(217_70_239_/_0.16))] shadow-[inset_0_1px_0_rgb(255_255_255_/_0.5)]"
                )}
              >
                <Icon
                  aria-hidden
                  className="size-[22px]"
                  strokeWidth={active ? 2.2 : 1.8}
                />
              </span>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
