"use client";

import { ChevronRight, LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { BranchSwitcher } from "@/components/branch-switcher";
import { BrandHero } from "@/components/brand-hero";
import { TabBar } from "@/components/ios/tab-bar";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/session-provider";
import { RealtimeListener } from "@/components/realtime-listener";
import { navigation, navSections, type NavGroup } from "@/lib/navigation";
import { can } from "@/lib/permissions";
import { useLogout } from "@/lib/use-logout";
import { cn } from "@/lib/utils";

const rowClass =
  "flex h-[30px] w-full items-center gap-2.5 rounded-[9px] px-2 text-[13px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";
const iconTileClass =
  "flex size-[22px] shrink-0 items-center justify-center rounded-[7px] bg-white/[0.07] text-white/60";
const activePageClass =
  "bg-[linear-gradient(135deg,#5b4df0_0%,#7c3aed_60%,#a21caf_100%)] text-white shadow-[0_8px_20px_-8px_rgba(124,58,237,0.85)]";
const activeTileClass = "bg-white/[0.18] text-white";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Nav labels are menu names; these routes use a different on-page title.
const pageTitles: Record<string, string> = {
  "/settings": "Settings",
  "/app-content": "App content",
  "/memberships": "Memberships",
  "/more": "More",
  "/members/referrals": "Referrals",
  "/help": "Help & FAQ",
  "/forbidden": "Access denied",
  "/wallet/transactions": "Wallet transactions",
  "/attendance/leaderboard": "Check-in leaderboard",
  "/classes/calendar": "Class calendar",
  "/classes/bookings": "Class bookings",
  "/classes/feedback": "Class feedback",
  "/staff/leave": "Leave requests"
};

function pageTitle(pathname: string) {
  if (pageTitles[pathname]) return pageTitles[pathname];
  const match = navigation
    .flatMap((group) => group.items)
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.label ?? "Dashboard";
}

function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/brand/brand-icon.png"
        alt=""
        width={512}
        height={512}
        className={cn("size-9", dark && "rounded-lg bg-white p-1")}
        priority
      />
      <div className="leading-tight">
        <p
          className={cn(
            "text-sm font-semibold tracking-tight",
            dark ? "text-white" : "text-foreground"
          )}
        >
          619 Fitness Studio
        </p>
        <p className={cn("text-xs", dark ? "text-white/50" : "text-muted-foreground")}>
          Gym operations
        </p>
      </div>
    </div>
  );
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const navId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { user } = useSession();
  const visibleGroups = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || can(user, item.permission))
    }))
    .filter((group) => group.items.length > 0);
  const activeGroup =
    visibleGroups.find((group) => group.items.some((item) => isActive(pathname, item.href)))
      ?.label ?? null;
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup);

  // The navigation remounts per route; keep the current page inside the rail's scroll viewport.
  useEffect(() => {
    document.querySelector('aside [aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, []);

  function renderGroup(group: NavGroup) {
    const Icon = group.icon;
    const open = openGroup === group.label;
    const panelId = `${navId}-nav-group-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const groupActive = group.items.some((item) => isActive(pathname, item.href));

    if (group.items.length === 1) {
      const item = group.items[0];
      const active = isActive(pathname, item.href);
      return (
        <Link
          key={group.label}
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(rowClass, active && activePageClass)}
        >
          <span className={cn(iconTileClass, active && activeTileClass)}>
            <Icon className="size-3.5" />
          </span>
          <span className="flex-1 truncate text-left">{group.label}</span>
        </Link>
      );
    }

    return (
      <div key={group.label}>
        <button
          type="button"
          onClick={() => setOpenGroup(open ? null : group.label)}
          aria-expanded={open}
          aria-controls={panelId}
          className={cn(rowClass, groupActive && "bg-white/10 text-white")}
        >
          <span className={cn(iconTileClass, groupActive && activeTileClass)}>
            <Icon className="size-3.5" />
          </span>
          <span className="flex-1 truncate text-left">{group.label}</span>
          <ChevronRight
            className={cn("size-3 shrink-0 text-white/35 transition-transform", open && "rotate-90")}
          />
        </button>
        <div
          id={panelId}
          hidden={!open}
          className="ml-[18px] space-y-0.5 border-l border-white/10 py-0.5 pl-2.5"
        >
          {group.items.map(({ href, label }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-7 items-center rounded-[7px] px-2 text-xs text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                  active && activePageClass,
                  active && "font-medium"
                )}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <nav className="space-y-0.5">
      {navSections.map((section) => {
        const groups = visibleGroups.filter((group) => group.section === section.id);
        if (groups.length === 0) return null;
        return (
          <div key={section.id} className="pt-3 first:pt-0">
            <p className="flex items-center gap-1.5 px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.13em] text-white/55">
              <span
                className="size-1 shrink-0 rounded-full"
                style={{ backgroundColor: section.dot }}
              />
              {section.label}
            </p>
            <div className="space-y-0.5">{groups.map(renderGroup)}</div>
          </div>
        );
      })}
    </nav>
  );
}

function UserBlock() {
  const { user } = useSession();
  const { logout, isPending } = useLogout();

  return (
    <div className="border-t border-white/10 pt-4">
      <BranchSwitcher tone="dark" />
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5 backdrop-blur-xl">
        <div className="flex size-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5b4df0,#d946ef)] text-sm font-semibold uppercase text-white shadow-[0_6px_16px_-8px_rgba(217,70,239,0.9)]">
          {user.name.slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs capitalize text-white/50">{user.role}</p>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="mt-3 w-full justify-start rounded-xl text-white/60 hover:bg-white/10 hover:text-white focus-visible:ring-white/70"
        onClick={logout}
        disabled={isPending}
      >
        <LogOut className="size-4" />
        {isPending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const heroHeading =
    pathname !== "/dashboard" &&
    (pathname in pageTitles ||
      navigation.some((group) => group.items.some((item) => item.href === pathname)));
  return (
    <div className="app-ground min-h-svh">
      <RealtimeListener />
      <aside className="sidebar-rail fixed inset-y-3 left-3 z-20 hidden w-64 flex-col rounded-[28px] border border-white/10 p-4 text-white shadow-[0_30px_80px_-40px_rgba(5,4,16,0.9)] md:flex print:hidden">
        <div className="px-1 pb-6">
          <Brand dark />
        </div>
        <div className="sidebar-scroll flex-1 overflow-y-auto">
          <Navigation key={pathname} />
        </div>
        <UserBlock />
      </aside>

      <div className="md:pl-[17.5rem] print:pl-0">
        <main
          className={cn(
            "mx-auto w-full max-w-6xl px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:p-8 md:pb-10 print:max-w-none print:p-0",
            heroHeading && "hero-heading"
          )}
        >
          <BrandHero brand={pathname === "/dashboard"} title={pageTitle(pathname)} />
          <div className={pathname === "/dashboard" ? undefined : "mt-6"}>{children}</div>
        </main>
      </div>
      <TabBar />
    </div>
  );
}
