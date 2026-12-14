import Link from "next/link";
import { currentUser, serverGet } from "@/lib/api/server";
import { LeadCard } from "@/components/leadcard";
import { DashboardControls } from "@/components/dashboardcontrols";
import { ChartFrame, DataTable } from "@/components/charts/chartframe";
import { TrendChart } from "@/components/charts/trendchart";
import { BarChart } from "@/components/charts/barchart";
import { Donut } from "@/components/charts/donut";
import { ProgressRing } from "@/components/charts/ring";
import { StatTile } from "@/components/charts/stattile";
import { PlanStrip } from "@/components/planstrip";
import { Icon } from "@/components/icons";
import { PLAN_COLOR, SERIES, STATUS_COLOR, STATUS_TRACK } from "@/components/charts/palette";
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

/** Greeting by the hour in India, where the team works. */
function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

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
    serverGet<LeadPage>("/restaurant-leads?due=1&pageSize=4"),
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
  // Who earned commission, most first; pending shown under the name.
  const earners = (stats.agents ?? [])
    .filter((agent) => agent.commission > 0 || agent.commissionPending > 0)
    .sort((a, b) => b.commission - a.commission || b.commissionPending - a.commissionPending || a.name.localeCompare(b.name));
  // A flat line along the foot of a tile says nothing: draw it only once there is data.
  const sparks = stats.series.length > 1 && !empty;

  return (
    <div className="space-y-6">
      {/* Hero: who, what today, and the one action that matters most. */}
      <section className="relative overflow-hidden rounded-3xl bg-[linear-gradient(120deg,#8b1e13_0%,#d13421_45%,#f47230_100%)] p-6 text-white shadow-raised md:p-8">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/10" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 right-40 size-56 rounded-full bg-white/10" />
        <span aria-hidden className="pointer-events-none absolute -left-10 bottom-0 size-28 rounded-full bg-[#f2a600]/25 blur-2xl" />

        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-white/80">{greeting()},</p>
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{user.name.split(" ")[0]} 👋</h1>
            <p className="mt-1 text-sm text-white/80">
              {roleLabel(user.role)} · {admin ? "every agent's restaurant leads" : "your restaurant leads"}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/leads?due=1"
                className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium backdrop-blur transition-colors hover:bg-white/25"
              >
                <Icon name="calendar" className="size-4" />
                {due.totalItems === 0
                  ? "No follow-ups due today"
                  : `${formatCount(due.totalItems)} follow-up${due.totalItems === 1 ? "" : "s"} due today`}
              </Link>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium backdrop-blur">
                <Icon name="plans" className="size-4" />
                {formatCount(totals.plansSold)} plan{totals.plansSold === 1 ? "" : "s"} sold ·{" "}
                {formatRupees(totals.salesValue)}
              </span>
            </div>
          </div>

          <Link
            href="/leads/new"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand-700 shadow-raised transition-transform hover:-translate-y-0.5"
          >
            <Icon name="add" className="size-4" />
            Add lead
          </Link>
        </div>
      </section>

      {/* Today's to-do: only when there is something on it. */}
      {due.items.length > 0 && (
        <section
          className="rounded-2xl border border-[#f6d58a] bg-[linear-gradient(135deg,#fff8e6,#ffffff_70%)] p-4 shadow-card"
          aria-labelledby="due-heading"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="due-heading" className="flex items-center gap-2 text-sm font-semibold text-ink">
              <span className="grid size-7 place-items-center rounded-lg bg-[#f2a600] text-white">
                <Icon name="calendar" className="size-4" />
              </span>
              Follow-ups due today
            </h2>
            {due.totalItems > due.items.length && (
              <Link href="/leads?due=1" className="text-sm font-medium text-brand-700">
                See all {due.totalItems} →
              </Link>
            )}
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
            {due.items.map((lead) => (
              <LeadCard key={lead.id} lead={lead} showAgent={admin} />
            ))}
          </ul>
        </section>
      )}

      <DashboardControls
        range={range}
        agentId={agentId}
        agents={team ? team.filter((member) => member.active).map(({ id, name }) => ({ id, name })) : null}
      >
        <p className="text-sm text-ink-muted">
          {scopeName} · {dayRange(stats.range.firstDay, stats.range.lastDay)}
        </p>

        <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-3">
          <StatTile
            label="Leads added"
            value={totals.leadsAdded}
            previous={previous?.leadsAdded}
            periodLabel={periodLabel}
            href="/leads"
            icon="store"
            tone="blue"
            spark={sparks ? stats.series.map((point) => point.leadsAdded) : undefined}
          />
          <StatTile
            label="Visits & calls"
            value={totals.conversations}
            previous={previous?.conversations}
            periodLabel={periodLabel}
            icon="phone"
            tone="orange"
            spark={sparks ? stats.series.map((point) => point.conversations) : undefined}
          />
          <StatTile
            label="Interested"
            value={totals.interested}
            hint={`${percent(totals.interested, totals.leadsAdded)} of the leads added`}
            href="/leads?status=interested"
            icon="heart"
            tone="violet"
          />
          <StatTile
            label="Work started"
            value={totals.started}
            previous={previous?.started}
            periodLabel={periodLabel}
            hint={`${percent(totals.started, totals.leadsAdded)} of the leads added`}
            href="/leads?status=open"
            icon="rocket"
            tone="pink"
          />
          {/* Rupee figures run long: the full row on a phone. */}
          <div className="col-span-2 sm:col-span-1">
            <StatTile
              label="Deposits collected"
              value={totals.deposits}
              money
              previous={previous?.deposits}
              periodLabel={periodLabel}
              hint="Taken in work updates"
              icon="wallet"
              tone="red"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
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
              icon="award"
              tone="aqua"
            />
          </div>
        </section>

        {empty && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line-strong bg-surface p-4">
            <p className="text-sm text-ink-muted">
              <span className="font-medium text-ink">No leads or visits in this period yet.</span> The charts fill up
              as the team adds restaurants. Pick a longer range, or add the first one.
            </p>
            <Link
              href="/leads/new"
              className="inline-flex items-center gap-1.5 rounded-control bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Icon name="add" className="size-4" /> Add lead
            </Link>
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-3">
          <ChartFrame
            className="xl:col-span-2"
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
                  cells: [bucketName(point.key), formatCount(point.leadsAdded), formatCount(point.conversations)],
                }))}
              />
            }
          />

          <ChartFrame

            title="Leads added, by status now"
            subtitle="Where this period's leads stand today"
            chart={
              <Donut
                label="Leads added by current status"
                totalLabel={totals.leadsAdded === 1 ? "lead" : "leads"}
                emptyText="No leads added yet"
                segments={STATUS_ORDER.map((status) => ({
                  key: status,
                  label: STATUS_LABEL[status],
                  value: stats.statuses[status],
                  color: STATUS_COLOR[status],
                  href: `/leads?status=${status}`,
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
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <section
            className="rounded-2xl border border-line bg-surface p-4 shadow-card xl:col-span-2"
            aria-labelledby="funnel-heading"
          >
            <h3 id="funnel-heading" className="text-sm font-semibold text-ink">
              From lead to finished website
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Share of the {formatCount(totals.leadsAdded)} leads added in this period that got this far
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <ProgressRing
                part={totals.interested}
                whole={totals.leadsAdded}
                label="Interested"
                color={STATUS_COLOR.interested}
                track={STATUS_TRACK.interested}
                href="/leads?status=interested"
              />
              <ProgressRing
                part={totals.started}
                whole={totals.leadsAdded}
                label="Work started"
                color={STATUS_COLOR.open}
                track={STATUS_TRACK.open}
                href="/leads?status=open"
              />
              <ProgressRing
                part={stats.statuses.closed}
                whole={totals.leadsAdded}
                label="Finished"
                color={STATUS_COLOR.closed}
                track={STATUS_TRACK.closed}
                href="/leads?status=closed"
              />
            </div>
          </section>

          <ChartFrame

            title="Plans sold"
            subtitle={`${formatRupees(totals.salesValue)} in sales · counted when the work starts`}
            chart={
              <Donut
                label="Plans sold by plan"
                totalLabel={totals.plansSold === 1 ? "plan sold" : "plans sold"}
                emptyText="No plans sold yet"
                segments={PLAN_TIERS.map((tier) => ({
                  key: tier,
                  label: planName(tier),
                  value: stats.plans[tier].sold,
                  color: PLAN_COLOR[tier],
                  note: formatRupees(stats.plans[tier].value),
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
        </div>

        <div className={earners.length > 0 ? "grid gap-4 xl:grid-cols-2" : "grid gap-4"}>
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
                    note:
                      [agentNote(agent), agent.commissionPending > 0 ? `${formatRupees(agent.commissionPending)} pending` : null]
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
      </DashboardControls>

      <PlanStrip plans={plans} admin={admin} />
    </div>
  );
}

/** Why a row stands apart from the active field team, shown under the name. */
function agentNote(agent: AgentFigures): string | undefined {
  if (!agent.role) return undefined; // the name already says "Removed account"
  if (!agent.active) return "Inactive";
  return agent.role === "agent" ? undefined : roleLabel(agent.role);
}
