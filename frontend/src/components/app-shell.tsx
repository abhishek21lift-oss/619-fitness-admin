"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, LogOut, Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@/components/ui/sheet";
import { useSession } from "@/components/session-provider";
import { RealtimeListener } from "@/components/realtime-listener";
import { apiSend } from "@/lib/api";
import { clearBranchCookie, readBranchCookie, writeBranchCookie } from "@/lib/branch-cookie";
import { navigation, navSections, type NavGroup } from "@/lib/navigation";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const rowClass =
  "flex h-[30px] w-full items-center gap-2.5 rounded-[9px] px-2 text-[13px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";
const iconTileClass =
  "flex size-[22px] shrink-0 items-center justify-center rounded-[7px] bg-white/[0.07] text-white/60";
const activePageClass =
  "bg-gradient-to-r from-[#5e5ce6] to-[#8b2fd6] text-white shadow-[0_4px_14px_-5px_rgba(139,47,214,0.7)]";
const activeTileClass = "bg-white/[0.16] text-white";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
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

function BranchSwitcher() {
  const { user, branches } = useSession();
  const branchId = useId();

  useEffect(() => {
    const stored = readBranchCookie();
    if (stored != null && !branches.some((branch) => branch.id === stored)) {
      writeBranchCookie(user.branch_id);
      window.location.reload();
    }
  }, [branches, user.branch_id]);

  if (branches.length < 2) return null;

  return (
    <div className="mb-4 space-y-1.5">
      <label
        htmlFor={branchId}
        className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55"
      >
        Branch
      </label>
      <Select
        value={String(user.branch_id)}
        onValueChange={(value) => {
          writeBranchCookie(Number(value));
          window.location.reload();
        }}
      >
        <SelectTrigger
          id={branchId}
          className="w-full border-white/15 bg-white/8 text-white/80 hover:bg-white/10 focus-visible:ring-white/70"
          aria-label="Active branch"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {branches.map((branch) => (
            <SelectItem key={branch.id} value={String(branch.id)}>
              {branch.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function UserBlock() {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const logout = useMutation({
    mutationFn: () => {
      clearBranchCookie();
      return apiSend<void>("/auth/logout", { csrfToken });
    },
    onSuccess: () => {
      queryClient.clear();
      router.replace("/login");
      router.refresh();
    }
  });

  return (
    <div className="border-t border-white/10 pt-4">
      <BranchSwitcher />
      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-2.5">
        <div className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#5e5ce6] to-[#e01e5a] text-sm font-semibold uppercase text-white">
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
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
      >
        <LogOut className="size-4" />
        {logout.isPending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="app-ground min-h-svh">
      <RealtimeListener />
      <aside className="sidebar-rail fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-white/5 bg-[#101014] p-4 text-white md:flex print:hidden">
        <div className="px-1 pb-6">
          <Brand dark />
        </div>
        <div className="sidebar-scroll flex-1 overflow-y-auto">
          <Navigation key={pathname} />
        </div>
        <UserBlock />
      </aside>

      <div className="md:pl-64 print:pl-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-black/5 bg-white/70 px-4 backdrop-blur-xl md:hidden print:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open navigation">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="sidebar-rail w-72 border-white/10 bg-[#101014] p-4 text-white [&_[data-slot=sheet-close]]:text-white/60 [&_[data-slot=sheet-close]]:hover:bg-white/10 [&_[data-slot=sheet-close]]:hover:text-white [&_[data-slot=sheet-close]]:focus-visible:ring-white/70"
            >
              <SheetHeader className="px-0 pt-1 pb-4">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SheetDescription className="sr-only">Main menu</SheetDescription>
                <Brand dark />
              </SheetHeader>
              <div className="flex h-[calc(100%-5rem)] flex-col">
                <div className="sidebar-scroll flex-1 overflow-y-auto">
                  <Navigation key={pathname} />
                </div>
                <UserBlock />
              </div>
            </SheetContent>
          </Sheet>
          <Brand />
        </header>

        <main className="mx-auto w-full max-w-6xl p-4 md:p-8 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}
