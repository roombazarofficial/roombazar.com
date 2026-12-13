import Link from "next/link";
import { currentUser, serverGet } from "@/lib/api/server";
import { LeadCard } from "@/components/leadcard";
import { DashboardControls } from "@/components/dashboardcontrols";
import { ChartFrame, DataTable } from "@/components/charts/chartframe";
import { TrendChart } from "@/components/charts/trendchart";
import { BarChart } from "@/components/charts/barchart";
import { StatTile } from "@/components/charts/stattile";
import { PlanStrip } from "@/components/planstrip";
import { SERIES } from "@/components/charts/palette";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  STATUS_LABEL,
  STATUS_ORDER,
  bucketTick,
  bucketTitle,
  dayRange,
  formatCount,
  formatRupees,
  percent,
} from "@/lib/format";
import { PLAN_TIER_LABEL } from "@/lib/plans";
import {
  PLAN_TIERS,
  RANGE_KEYS,
  isLeadAdmin,
  roleLabel,
  type AgentFigures,
  type LeadPage,
  type LeadPlan,
  type LeadStats,
  type RangeKey,
  type TeamMember,
} from "@/types/lead";

export const metadata = { title: "Dashboard" };

type Search = Record<string, string | undefined>;

/** The range always ends today, so its last bucket is still filling up. */
const CURRENT: Record<LeadStats["range"]["granularity"], string> = {
  day: "today",
  week: "this week",
  month: "this month",
};

const PER: Record<LeadStats["range"]["granularity"], string> = {
  day: "per day",
  week: "per week",
  month: "per month",
};

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const user = await currentUser();
  if (!user) return null; // the layout has already sent them to sign in

  const admin = isLeadAdmin(user);
  const range: RangeKey = RANGE_KEYS.includes(params.range as RangeKey) ? (params.range as RangeKey) : "30";
  const agentId = admin && params.agentId ? params.agentId : null;

  const statsQuery = new URLSearchParams({ range });
  if (agentId) statsQuery.set("agentId", agentId);

  const [stats, due, team, plans] = await Promise.all([
    serverGet<LeadStats>(`/restaurant-leads/stats?${statsQuery}`),
    serverGet<LeadPage>("/restaurant-leads?due=1&pageSize=5"),
    admin ? serverGet<TeamMember[]>("/lead-agents") : Promise.resolve(null),
    serverGet<LeadPlan[]>("/lead-plans"),
  ]);

  const { totals, previous } = stats;
  const periodLabel = range === "all" ? undefined : `previous ${range} days`;
  const selectedAgent = agentId ? team?.find((member) => member.id === agentId) : undefined;
  const scopeName = agentId ? (selectedAgent?.name ?? "This agent") : admin ? "Your team" : "You";
  const empty = totals.leadsAdded === 0 && totals.conversations === 0;
  const lastKey = stats.series.at(-1)?.key;
  const bucketName = (key: string) =>
    `${bucketTitle(key, stats.range.granularity)}${key === lastKey ? " (so far)" : ""}`;
  const planName = (tier: (typeof PLAN_TIERS)[number]) =>
    plans.find((plan) => plan.tier === tier)?.name ?? PLAN_TIER_LABEL[tier];
  const hasSales = totals.plansSold > 0 || totals.commission > 0 || totals.commissionPending > 0;
  // Who earned commission, most first; pending shown under the name.
  const earners = (stats.agents ?? [])
    .filter((agent) => agent.commission > 0 || agent.commissionPending > 0)
    .sort((a, b) => b.commission - a.commission || b.commissionPending - a.commissionPending || a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Hi, {user.name.split(" ")[0]}</h1>
          <p className="text-sm text-ink-muted">
            {roleLabel(user.role)} · {admin ? "every agent's restaurant leads" : "your restaurant leads"}
          </p>
        </div>
        <Link href="/leads/new" className={buttonStyles()}>
          + Add lead
        </Link>
      </div>

      {/* Today's to-do sits above the filters: it is not part of any date range. */}
      <section className="rounded-card border border-line bg-surface p-4 shadow-card" aria-labelledby="due-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="due-heading" className="flex items-center gap-2 text-sm font-semibold text-ink">
            Follow-ups due today
            {due.totalItems > 0 && (
              <Badge tone="warning">
                <span aria-hidden>⏰</span> {due.totalItems} due
              </Badge>
            )}
          </h2>
          {due.totalItems > due.items.length && (
            <Link href="/leads?due=1" className="text-sm font-medium text-brand-700">
              See all {due.totalItems}
            </Link>
          )}
        </div>
        {due.items.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">Nothing due today.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
            {due.items.map((lead) => (
              <LeadCard key={lead.id} lead={lead} showAgent={admin} />
            ))}
          </ul>
        )}
      </section>

      <PlanStrip plans={plans} admin={admin} />

      <DashboardControls
        range={range}
        agentId={agentId}
        agents={team ? team.filter((member) => member.active).map(({ id, name }) => ({ id, name })) : null}
      >
        <p className="text-sm text-ink-muted">
          {scopeName} · {dayRange(stats.range.firstDay, stats.range.lastDay)}
        </p>

        <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatTile
            label="Leads added"
            value={totals.leadsAdded}
            previous={previous?.leadsAdded}
            periodLabel={periodLabel}
            href="/leads"
          />
          <StatTile
            label="Visits & calls"
            value={totals.conversations}
            previous={previous?.conversations}
            periodLabel={periodLabel}
          />
          <StatTile
            label="Interested"
            value={totals.interested}
            hint={`${percent(totals.interested, totals.leadsAdded)} of the leads added`}
            href="/leads?status=interested"
          />
          <StatTile
            label="Work started"
            value={totals.started}
            previous={previous?.started}
            periodLabel={periodLabel}
            hint={`${percent(totals.started, totals.leadsAdded)} of the leads added`}
            href="/leads?status=open"
          />
          {/* Rupee figures run long: the full row on a phone. */}
          <div className="col-span-2 lg:col-span-1">
            <StatTile
              label="Deposits collected"
              value={totals.deposits}
              money
              previous={previous?.deposits}
              periodLabel={periodLabel}
              hint="Taken in work updates"
            />
          </div>
          <div className="col-span-2 lg:col-span-1">
            <StatTile
              label={admin && !agentId ? "Commission earned by agents" : "Commission earned"}
              value={totals.commission}
              money
              previous={previous?.commission}
              periodLabel={periodLabel}
              hint={
                totals.commissionPending > 0
                  ? `On leads closed in this period · ${formatRupees(totals.commissionPending)} more when open work closes`
                  : "On leads closed in this period"
              }
              href="/leads?status=closed"
            />
          </div>
        </section>

        {hasSales && (
          <div className={earners.length > 0 ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
            <ChartFrame
              title="Plans sold, by plan"
              subtitle={`${formatCount(totals.plansSold)} sold for ${formatRupees(totals.salesValue)} · counted when the work starts`}
              chart={
                <BarChart
                  label="Plans sold by plan"
                  series={[{ key: "sold", label: "Plans sold", unit: "sold", color: SERIES.leads, total: totals.plansSold }]}
                  rows={PLAN_TIERS.map((tier) => ({
                    key: tier,
                    label: planName(tier),
                    values: [stats.plans[tier].sold],
                  }))}
                />
              }
              table={
                <DataTable
                  caption="Plans sold by plan"
                  columns={[{ label: "Plan" }, { label: "Sold", numeric: true }, { label: "Sold for", numeric: true }]}
                  rows={PLAN_TIERS.map((tier) => ({
                    key: tier,
                    cells: [planName(tier), formatCount(stats.plans[tier].sold), formatRupees(stats.plans[tier].value)],
                  }))}
                />
              }
            />

            {earners.length > 0 && (
              <ChartFrame
                title="Commission earned, by agent"
                subtitle="On leads closed in this period. Pending: what their open work will earn."
                chart={
                  <BarChart
                    label="Commission earned by agent"
                    series={[{ key: "commission", label: "Commission earned", unit: "commission", color: SERIES.commission, money: true }]}
                    rows={earners.map((agent) => ({
                      key: agent.id,
                      label: agent.name,
                      note: [agentNote(agent), agent.commissionPending > 0 ? `${formatRupees(agent.commissionPending)} pending` : null]
                        .filter(Boolean)
                        .join(" · ") || undefined,
                      values: [agent.commission],
                    }))}
                  />
                }
                table={
                  <DataTable
                    caption="Commission by agent"
                    columns={[{ label: "Agent" }, { label: "Earned", numeric: true }, { label: "Pending", numeric: true }]}
                    rows={earners.map((agent) => ({
                      key: agent.id,
                      cells: [agent.name, formatRupees(agent.commission), formatRupees(agent.commissionPending)],
                    }))}
                  />
                }
              />
            )}
          </div>
        )}

        {empty ? (
          <div className="rounded-card border border-dashed border-line-strong bg-surface p-8 text-center">
            <p className="font-medium text-ink">No leads added or visits logged in this period.</p>
            <p className="mt-1 text-sm text-ink-muted">Pick a longer range, or add the first restaurant.</p>
            <Link href="/leads/new" className={buttonStyles({ className: "mt-4", size: "sm" })}>
              + Add lead
            </Link>
          </div>
        ) : (
          <>
            <ChartFrame
              title={`Leads added and visits & calls, ${PER[stats.range.granularity]}`}
              subtitle={`${dayRange(stats.range.firstDay, stats.range.lastDay)}${
                stats.series.length > 1 ? ` · dashed line: ${CURRENT[stats.range.granularity]} so far` : ""
              }`}
              legend={[
                { label: "Leads added", color: SERIES.leads, mark: "line" },
                { label: "Visits & calls", color: SERIES.conversations, mark: "line" },
              ]}
              chart={
                <TrendChart
                  label={`Leads added and visits and calls ${PER[stats.range.granularity]}`}
                  ticks={stats.series.map((point) => bucketTick(point.key, stats.range.granularity))}
                  titles={stats.series.map((point) => bucketName(point.key))}
                  partialLast
                  series={[
                    {
                      key: "leads",
                      label: "Leads added",
                      endLabel: "Leads",
                      color: SERIES.leads,
                      values: stats.series.map((point) => point.leadsAdded),
                    },
                    {
                      key: "conversations",
                      label: "Visits & calls",
                      endLabel: "Visits",
                      color: SERIES.conversations,
                      values: stats.series.map((point) => point.conversations),
                    },
                  ]}
                />
              }
              table={
                <DataTable
                  caption="Leads added and visits and calls per period"
                  columns={[
                    { label: stats.range.granularity === "day" ? "Day" : stats.range.granularity === "week" ? "Week" : "Month" },
                    { label: "Leads added", numeric: true },
                    { label: "Visits & calls", numeric: true },
                  ]}
                  rows={[...stats.series].reverse().map((point) => ({
                    key: point.key,
                    cells: [
                      bucketName(point.key),
                      formatCount(point.leadsAdded),
                      formatCount(point.conversations),
                    ],
                  }))}
                />
              }
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <ChartFrame
                title="Leads added, by status now"
                subtitle={`Where the ${formatCount(totals.leadsAdded)} leads added in this period stand today`}
                chart={
                  <BarChart
                    label="Leads added by current status"
                    series={[{ key: "leads", label: "Leads", unit: "leads", color: SERIES.leads, total: totals.leadsAdded }]}
                    rows={STATUS_ORDER.map((status) => ({
                      key: status,
                      label: STATUS_LABEL[status],
                      values: [stats.statuses[status]],
                    }))}
                  />
                }
                table={
                  <DataTable
                    caption="Leads added by current status"
                    columns={[{ label: "Status" }, { label: "Leads", numeric: true }, { label: "Share", numeric: true }]}
                    rows={STATUS_ORDER.map((status) => ({
                      key: status,
                      cells: [
                        STATUS_LABEL[status],
                        formatCount(stats.statuses[status]),
                        percent(stats.statuses[status], totals.leadsAdded),
                      ],
                    }))}
                  />
                }
              />

              <ChartFrame
                title="Visits & calls, by the status they set"
                subtitle={`${formatCount(totals.conversations)} visits and calls logged in this period`}
                chart={
                  <BarChart
                    label="Visits and calls by the status they set"
                    series={[
                      {
                        key: "conversations",
                        label: "Visits & calls",
                        unit: "visits & calls",
                        color: SERIES.conversations,
                        total: totals.conversations,
                      },
                    ]}
                    rows={STATUS_ORDER.map((status) => ({
                      key: status,
                      label: STATUS_LABEL[status],
                      values: [stats.outcomes[status]],
                    }))}
                  />
                }
                table={
                  <DataTable
                    caption="Visits and calls by the status they set"
                    columns={[{ label: "Status set" }, { label: "Visits & calls", numeric: true }, { label: "Share", numeric: true }]}
                    rows={STATUS_ORDER.map((status) => ({
                      key: status,
                      cells: [
                        STATUS_LABEL[status],
                        formatCount(stats.outcomes[status]),
                        percent(stats.outcomes[status], totals.conversations),
                      ],
                    }))}
                  />
                }
              />
            </div>

            {stats.agents && stats.agents.length > 0 && (
              <ChartFrame
                title="Leads added and visits & calls, by agent"
                subtitle="Busiest first. Active agents with nothing in this period show as 0."
                legend={[
                  { label: "Leads added", color: SERIES.leads, mark: "rect" },
                  { label: "Visits & calls", color: SERIES.conversations, mark: "rect" },
                ]}
                chart={
                  <BarChart
                    label="Leads added and visits and calls by agent"
                    series={[
                      { key: "leads", label: "Leads added", unit: "leads added", color: SERIES.leads },
                      { key: "conversations", label: "Visits & calls", unit: "visits & calls", color: SERIES.conversations },
                    ]}
                    rows={stats.agents.map((agent) => ({
                      key: agent.id,
                      label: agent.name,
                      note: agentNote(agent),
                      values: [agent.leadsAdded, agent.conversations],
                    }))}
                  />
                }
                table={
                  <DataTable
                    caption="Figures by agent"
                    columns={[
                      { label: "Agent" },
                      { label: "Leads added", numeric: true },
                      { label: "Visits & calls", numeric: true },
                      { label: "Interested", numeric: true },
                      { label: "Work started", numeric: true },
                      { label: "Deposits", numeric: true },
                      { label: "Commission", numeric: true },
                    ]}
                    rows={stats.agents.map((agent) => ({
                      key: agent.id,
                      cells: [
                        <span key="name">
                          <Link href={`/leads?agentId=${agent.id}`} className="text-brand-700 underline-offset-2 hover:underline">
                            {agent.name}
                          </Link>
                          {agentNote(agent) && <span className="text-ink-muted"> · {agentNote(agent)}</span>}
                        </span>,
                        formatCount(agent.leadsAdded),
                        formatCount(agent.conversations),
                        formatCount(agent.interested),
                        formatCount(agent.started),
                        formatRupees(agent.deposits),
                        formatRupees(agent.commission),
                      ],
                    }))}
                  />
                }
              />
            )}
          </>
        )}
      </DashboardControls>
    </div>
  );
}

/** Why a row stands apart from the active field team, shown under the name. */
function agentNote(agent: AgentFigures): string | undefined {
  if (!agent.role) return undefined; // the name already says "Removed account"
  if (!agent.active) return "Inactive";
  return agent.role === "agent" ? undefined : roleLabel(agent.role);
}
