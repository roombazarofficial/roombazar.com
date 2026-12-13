"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/classnames";

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

function active(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/leads") return pathname.startsWith("/leads") && pathname !== "/leads/new";
  return pathname.startsWith(href);
}

/** Top links on desktop, a bottom tab bar on phones (where agents work). */
export function AppNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <>
      <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-control px-3 py-2 text-sm font-medium transition-colors",
              active(pathname, item.href)
                ? "bg-brand-50 text-brand-700"
                : "text-ink-muted hover:bg-surface-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
        aria-label="Main"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-2xs font-medium",
              active(pathname, item.href) ? "text-brand-700" : "text-ink-muted",
            )}
          >
            <span aria-hidden className="text-lg leading-none">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
