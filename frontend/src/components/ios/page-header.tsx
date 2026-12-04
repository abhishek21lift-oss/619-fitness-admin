"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/session-provider";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
  showAvatar = true
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  showAvatar?: boolean;
}) {
  const { user } = useSession();
  const pathname = usePathname();
  const sentinel = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const avatar = showAvatar && pathname !== "/more";
  const initial = user.name.slice(0, 1).toUpperCase();

  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        aria-hidden
        className={cn(
          "ios-titlebar fixed inset-x-0 top-0 z-40 flex h-11 items-center justify-center px-12 transition duration-200 md:hidden",
          compact
            ? "translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-2 opacity-0"
        )}
      >
        <p className="truncate text-[17px] font-semibold">{title}</p>
        {avatar && (
          <Link
            href="/more"
            aria-label="Open more"
            className="absolute right-0 flex size-11 items-center justify-center"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5b4df0,#d946ef)] text-xs font-semibold uppercase text-white shadow-[0_6px_16px_-8px_rgba(217,70,239,0.9)]">
              {initial}
            </span>
          </Link>
        )}
      </div>

      <header className="px-1 pb-4 pt-2 md:pb-6 md:pt-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[34px] font-bold leading-[41px] tracking-[-0.035em] md:text-[2rem] md:font-semibold md:leading-tight md:tracking-[-0.03em]">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 text-[13px] text-[var(--ios-secondary)] md:text-sm md:text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          {avatar && (
            <Link
              href="/more"
              aria-label="Open more"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5b4df0,#d946ef)] text-sm font-semibold uppercase text-white shadow-[0_6px_16px_-8px_rgba(217,70,239,0.9)] md:hidden"
            >
              {initial}
            </Link>
          )}
          {actions && <div className="hidden shrink-0 items-center gap-2 md:flex">{actions}</div>}
        </div>
        {actions && <div className="mt-3 flex flex-wrap items-center gap-2 md:hidden">{actions}</div>}
      </header>

      <div aria-hidden ref={sentinel} className="h-px w-full" />
    </>
  );
}
