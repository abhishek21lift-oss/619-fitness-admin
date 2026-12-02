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
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === activeHref;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-[49px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
                active ? "text-[var(--ios-tint)]" : "text-[var(--ios-secondary)]"
              )}
            >
              <Icon
                aria-hidden
                className="size-[22px]"
                strokeWidth={active ? 2.2 : 1.8}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
