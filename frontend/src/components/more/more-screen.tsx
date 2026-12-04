"use client";

import { LogOut, Search } from "lucide-react";
import { useState } from "react";
import { BranchSwitcher } from "@/components/branch-switcher";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { PageHeader } from "@/components/ios/page-header";
import { useSession } from "@/components/session-provider";
import { navSections, visibleNavigation } from "@/lib/navigation";
import { useLogout } from "@/lib/use-logout";

export function MoreScreen() {
  const { user, branches } = useSession();
  const { logout, isPending } = useLogout();
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const groups = visibleNavigation(user)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !q || item.label.toLowerCase().includes(q))
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="More" showAvatar={false} />

      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--ios-secondary)]"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search menu"
          aria-label="Search menu"
          className="ios-search w-full pl-9 pr-3 text-base outline-none placeholder:text-[var(--ios-secondary)] focus-visible:ring-2 focus-visible:ring-[var(--ios-tint)]"
        />
      </div>

      {groups.length === 0 && <ListEmpty>No menu items match “{query}”.</ListEmpty>}

      {navSections.map((section) => {
        const items = groups
          .filter((group) => group.section === section.id)
          .flatMap((group) => group.items);
        if (items.length === 0) return null;
        return (
          <ListSection key={section.id} title={section.label}>
            {items.map((item) => (
              <ListRow key={item.href} href={item.href} title={item.label} />
            ))}
          </ListSection>
        );
      })}

      {branches.length > 1 && (
        <ListSection title="Branch">
          <div className="p-4">
            <BranchSwitcher />
          </div>
        </ListSection>
      )}

      <ListSection title="Account">
        <ListRow
          title={user.name}
          subtitle={user.role}
          leading={
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5b4df0,#d946ef)] shadow-[0_6px_16px_-8px_rgba(217,70,239,0.9)] text-sm font-semibold uppercase text-white">
              {user.name.slice(0, 1)}
            </span>
          }
        />
        <button
          type="button"
          onClick={logout}
          disabled={isPending}
          className="ios-row w-full justify-start text-left text-[17px] text-[var(--ios-negative)] disabled:opacity-50"
        >
          <LogOut aria-hidden className="size-5" />
          {isPending ? "Signing out…" : "Sign out"}
        </button>
      </ListSection>
    </div>
  );
}
