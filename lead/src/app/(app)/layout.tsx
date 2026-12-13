import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/api/server";
import { Brand } from "@/components/brand";
import { AppNav } from "@/components/appnav";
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
  const items = [
    { href: "/", label: "Dashboard", icon: "📊" },
    { href: "/leads", label: "Leads", icon: "📋" },
    { href: "/leads/new", label: "Add lead", icon: "➕" },
    { href: "/plans", label: "Plans", icon: "💎" },
    ...(admin ? [{ href: "/agents", label: "Agents", icon: "👥" }] : []),
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/" aria-label="Dashboard">
            <Brand />
          </Link>
          <AppNav items={items} />
          <div className="flex items-center gap-3">
            <span className="hidden text-right text-xs leading-tight text-ink-muted sm:block">
              <span className="block font-medium text-ink">{user.name}</span>
              {roleLabel(user.role)}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
