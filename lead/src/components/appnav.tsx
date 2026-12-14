"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icons";
import { cn } from "@/lib/utils/classnames";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

function active(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/leads") return pathname.startsWith("/leads") && pathname !== "/leads/new";
  return pathname.startsWith(href);
}

/** The sidebar's links, on a dark panel from tablet up. */
export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-1" aria-label="Main">
      {items.map((item) => {
        const current = active(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              current
                ? "bg-[linear-gradient(135deg,#df4934,#a92517)] text-white shadow-[0_6px_16px_-6px_rgb(209_52_33/0.7)]"
                : "text-white/70 hover:bg-white/10 hover:text-white",
            )}
          >
            <span
              className={cn(
                "grid size-8 place-items-center rounded-lg transition-colors",
                current ? "bg-white/20" : "bg-white/5 group-hover:bg-white/10",
              )}
            >
              <Icon name={item.icon} className="size-[18px]" />
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** A bottom tab bar on phones, where agents work one-handed. */
export function TabBar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      aria-label="Main"
    >
      {items.map((item) => {
        const current = active(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-2xs font-medium",
              current ? "text-brand-700" : "text-ink-muted",
            )}
          >
            <span
              className={cn(
                "grid h-7 w-12 place-items-center rounded-full transition-colors",
                current && "bg-brand-100",
              )}
            >
              <Icon name={item.icon} className="size-5" />
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
