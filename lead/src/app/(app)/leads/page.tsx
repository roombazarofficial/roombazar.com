import Link from "next/link";
import { currentUser, serverGet } from "@/lib/api/server";
import { LeadCard } from "@/components/leadcard";
import { buttonStyles } from "@/components/ui/button";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/format";
import { isLeadAdmin, type LeadPage, type TeamMember } from "@/types/lead";

export const metadata = { title: "Leads" };

type Search = Record<string, string | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const user = await currentUser();
  const admin = user ? isLeadAdmin(user) : false;

  const query = new URLSearchParams();
  for (const key of ["status", "query", "agentId", "due", "page"] as const) {
    const value = params[key];
    if (value) query.set(key, value);
  }
  query.set("pageSize", "20");

  const [page, agents] = await Promise.all([
    serverGet<LeadPage>(`/restaurant-leads?${query}`),
    admin ? serverGet<TeamMember[]>("/lead-agents") : Promise.resolve([] as TeamMember[]),
  ]);

  const pageHref = (n: number) => {
    const next = new URLSearchParams(query);
    next.delete("pageSize");
    next.set("page", String(n));
    return `/leads?${next}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {params.due ? "Follow-ups due" : "Leads"}
          <span className="ml-2 text-base font-normal text-ink-subtle">{page.totalItems}</span>
        </h1>
        <Link href="/leads/new" className={buttonStyles({ size: "sm" })}>
          + Add lead
        </Link>
      </div>

      {/* A plain GET form: filters work before any JavaScript has loaded on a slow phone. */}
      <form method="get" className="grid gap-2 rounded-card border border-line bg-surface p-3 shadow-card sm:grid-cols-[1fr_auto_auto_auto]">
        <input
          name="query"
          defaultValue={params.query}
          placeholder="Search restaurant, owner, mobile, area…"
          className="h-10 rounded-control border border-line-strong px-3 text-sm outline-none focus:border-brand-600"
        />
        <select name="status" defaultValue={params.status ?? ""} className="h-10 rounded-control border border-line-strong bg-surface px-3 text-sm">
          <option value="">All statuses</option>
          {STATUS_ORDER.map((status) => (
            <option key={status} value={status}>{STATUS_LABEL[status]}</option>
          ))}
        </select>
        {admin && (
          <select name="agentId" defaultValue={params.agentId ?? ""} className="h-10 rounded-control border border-line-strong bg-surface px-3 text-sm">
            <option value="">All agents</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>{agent.name}</option>
            ))}
          </select>
        )}
        {params.due && <input type="hidden" name="due" value="1" />}
        <button type="submit" className={buttonStyles({ size: "sm", variant: "secondary" })}>
          Filter
        </button>
      </form>

      {(params.query || params.status || params.agentId || params.due) && (
        <Link href="/leads" className="text-sm text-brand-700 underline">
          Clear filters
        </Link>
      )}

      {page.items.length === 0 ? (
        <p className="rounded-card border border-dashed border-line bg-surface p-8 text-center text-sm text-ink-muted">
          No leads match.
        </p>
      ) : (
        <ul className="space-y-2">
          {page.items.map((lead) => (
            <LeadCard key={lead.id} lead={lead} showAgent={admin} />
          ))}
        </ul>
      )}

      {page.totalPages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pages">
          {page.page > 1 ? <Link href={pageHref(page.page - 1)} className="text-brand-700">← Previous</Link> : <span />}
          <span className="text-ink-muted">Page {page.page} of {page.totalPages}</span>
          {page.page < page.totalPages ? <Link href={pageHref(page.page + 1)} className="text-brand-700">Next →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
