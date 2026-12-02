import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function ListSection({
  title,
  action,
  children
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      {(title || action) && (
        <div className="flex items-end justify-between gap-3 px-4">
          {title ? (
            <h2 className="text-[13px] font-normal uppercase tracking-[0.02em] text-[var(--ios-secondary)]">
              {title}
            </h2>
          ) : (
            <span />
          )}
          {action}
        </div>
      )}
      <div className="ios-group divide-y divide-[var(--ios-separator)]">{children}</div>
    </section>
  );
}

export function ListEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="ios-row justify-center text-sm text-[var(--ios-secondary)]">{children}</p>
  );
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  href,
  onClick,
  chevron,
  className
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
}) {
  const showChevron = chevron ?? Boolean(href);
  const content = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] leading-[22px]">{title}</div>
        {subtitle && (
          <div className="truncate text-[13px] leading-[18px] text-[var(--ios-secondary)]">
            {subtitle}
          </div>
        )}
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-2">{trailing}</div>}
      {showChevron && (
        <ChevronRight aria-hidden className="size-4 shrink-0 text-[var(--ios-secondary)]" />
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cn("ios-row", className)}>
        {content}
      </Link>
    );
  }

  return (
    <div
      className={cn("ios-row", onClick && "cursor-pointer", className)}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {content}
    </div>
  );
}
