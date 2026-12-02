"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Dumbbell, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
import { navigation } from "@/lib/navigation";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Dumbbell className="size-4" />
      </div>
      <div className="leading-tight">
        <p className="text-sm font-semibold tracking-tight">619 Fitness Studio</p>
        <p className="text-xs text-sidebar-foreground/60">Gym operations</p>
      </div>
    </div>
  );
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useSession();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  return (
    <nav className="space-y-1">
      {navigation.map((group) => {
        const Icon = group.icon;
        const items = group.items.filter(
          (item) => !item.permission || can(user, item.permission)
        );
        if (items.length === 0) return null;
        const open = openGroup === group.label;
        const panelId = `nav-group-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        const groupActive = items.some((item) => isActive(pathname, item.href));
        if (items.length === 1) {
          const item = items[0];
          return (
            <Link
              key={group.label}
              href={item.href}
              onClick={onNavigate}
              aria-current={groupActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-semibold uppercase tracking-wider transition-colors",
                groupActive
                  ? "text-sidebar-foreground"
                  : "text-sidebar-foreground/40 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              )}
            >
              <Icon className="size-3" />
              <span className="flex-1 text-left">{group.label}</span>
            </Link>
          );
        }
        return (
          <div key={group.label} className="space-y-1">
            <button
              type="button"
              onClick={() => setOpenGroup(open ? null : group.label)}
              aria-expanded={open}
              aria-controls={panelId}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[10px] font-semibold uppercase tracking-wider transition-colors",
                groupActive
                  ? "text-sidebar-foreground"
                  : "text-sidebar-foreground/40 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              )}
            >
              <Icon className="size-3" />
              <span className="flex-1 text-left">{group.label}</span>
              <ChevronRight
                className={cn("size-3 transition-transform", open && "rotate-90")}
              />
            </button>
            <div id={panelId} hidden={!open} className="space-y-1">
              {items.map(({ href, label }) => {
                const active = isActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                    )}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function BranchSwitcher() {
  const { user, branches } = useSession();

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
        htmlFor="activeBranch"
        className="text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40"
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
        <SelectTrigger id="activeBranch" className="w-full" aria-label="Active branch">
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
    <div className="border-t border-sidebar-border pt-4">
      <BranchSwitcher />
      <div className="flex items-center gap-3">
        <div className="flex size-9 items-center justify-center rounded-full bg-sidebar-accent text-sm font-semibold uppercase">
          {user.name.slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs capitalize text-sidebar-foreground/60">{user.role}</p>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="mt-3 w-full justify-start text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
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
  return (
    <div className="min-h-svh bg-muted/30">
      <RealtimeListener />
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:flex print:hidden">
        <div className="px-1 pb-6">
          <Brand />
        </div>
        <div className="sidebar-scroll flex-1 overflow-y-auto">
          <Navigation />
        </div>
        <UserBlock />
      </aside>

      <div className="md:pl-64 print:pl-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur md:hidden print:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open navigation">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-4 text-sidebar-foreground">
              <SheetHeader className="px-0 pt-1 pb-4">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SheetDescription className="sr-only">Main menu</SheetDescription>
                <Brand />
              </SheetHeader>
              <div className="flex h-[calc(100%-5rem)] flex-col">
                <div className="sidebar-scroll flex-1 overflow-y-auto">
                  <Navigation />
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
