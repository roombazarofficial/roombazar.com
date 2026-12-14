import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/api/server";
import { Brand } from "@/components/brand";
import { SideNav, TabBar, type NavItem } from "@/components/appnav";
import { Icon } from "@/components/icons";
import { SignOutButton } from "@/components/signoutbutton";
import { isLeadAdmin, LEAD_TEAM_ROLES, roleLabel } from "@/types/lead";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");

  if (!LEAD_TEAM_ROLES.includes(user.role)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
        <Brand />
        <h1 className="text-xl font-semibold text-ink">No access</h1>
        <p className="text-sm text-ink-muted">
          {user.email} is not a lead account. Field agent accounts are made by a lead admin; lead admin
          accounts by a RoomBazar super admin.
        </p>
        <SignOutButton className="self-start" />
      </main>
    );
  }

  const admin = isLeadAdmin(user);
  const items: NavItem[] = [
    { href: "/", label: "Dashboard", icon: "dashboard" },
    { href: "/leads", label: "Leads", icon: "leads" },
    { href: "/leads/new", label: "Add lead", icon: "add" },
    { href: "/plans", label: "Plans", icon: "plans" },
    ...(admin ? [{ href: "/agents", label: "Agents", icon: "agents" } as NavItem] : []),
  ];
  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-[#f7f4f3] pb-20 md:pb-0 md:pl-64 print:bg-white print:p-0">
      {/* Sidebar, tablet and up. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 print:hidden flex-col bg-[linear-gradient(180deg,#24120f_0%,#170c0a_100%)] px-4 py-5 md:flex">
        <Link href="/" aria-label="Dashboard" className="px-2">
          <Brand inverse />
        </Link>

        <p className="mt-8 px-3 text-2xs font-semibold uppercase tracking-[0.14em] text-white/40">Menu</p>
        <div className="mt-2">
          <SideNav items={items} />
        </div>

        <div className="mt-auto space-y-3">
          <Link
            href="/leads/new"
            className="block rounded-2xl bg-[linear-gradient(135deg,#f47230,#d13421)] p-4 text-white shadow-[0_10px_24px_-12px_rgb(244_114_48/0.8)]"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-white/20">
              <Icon name="store" className="size-[18px]" />
            </span>
            <span className="mt-2 block text-sm font-semibold">Visited a restaurant?</span>
            <span className="block text-xs text-white/80">Add it as a lead in a minute →</span>
          </Link>

          <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#6a4ce2,#ee7fac)] text-sm font-semibold text-white">
              {initials || "?"}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium text-white">{user.name}</span>
              <span className="block text-xs text-white/50">{roleLabel(user.role)}</span>
            </span>
            <SignOutButton className="text-xs text-white/60 hover:text-white" />
          </div>
        </div>
      </aside>

      {/* Phone header: the sidebar's job moves to the tab bar. */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur md:hidden print:hidden">
        <div className="flex h-14 items-center justify-between gap-4 px-4">
          <Link href="/" aria-label="Dashboard">
            <Brand />
          </Link>
          <div className="flex items-center gap-3">
            <span className="grid size-8 place-items-center rounded-full bg-[linear-gradient(135deg,#6a4ce2,#ee7fac)] text-xs font-semibold text-white">
              {initials || "?"}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8 print:max-w-none print:p-0">{children}</main>
      <TabBar items={items} />
    </div>
  );
}
