import {
  WORK_STATUSES,
  type ActivityFact,
  type LeadFact,
  type WonLeadFact,
} from "src/domain/restaurantlead.entity";
import {
  LEAD_PLAN_TIERS,
  commissionAmount,
  type LeadPlanTier,
} from "src/domain/leadplan.entity";
import {
  emptyStatusCounts,
  type StatusCounts,
} from "src/persistence/ports/restaurantleads.repository";

/*
  Dashboard numbers for the lead app.

  Pure functions, so the date arithmetic — the part that is easy to get wrong —
  is tested without a database.

  Every figure on the dashboard is one of four slices of the chosen range,
  which is what lets the tiles, the charts and the agent table agree:

    - leads ADDED in the range, counted by where they stand now
      (leads added, interested, work started, the status chart);
    - visits and calls LOGGED in the range, counted by what the owner said
      (visits & calls, the outcome chart);
    - deposits TAKEN in the range, from the work updates (deposits);
    - deals WON or FINISHED in the range, by the plan they were sold on: a
      plan counts as sold when its work starts, and the agent earns the
      commission when the work finishes (plans sold, commission).

  Pending commission is the one figure outside the range: what agents will
  earn when the work open right now finishes.
*/

export const RANGE_KEYS = ["7", "30", "90", "all"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];
export type Granularity = "day" | "week" | "month";

/*
  Days are India Standard Time (+05:30, no daylight saving): this is an
  India-only sales team, and a visit at 1 a.m. IST belongs to that day, not to
  the previous UTC one.
*/
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

export interface Window {
  /** Inclusive. */
  from: Date;
  /** Exclusive. */
  to: Date;
}

export interface StatsRange extends Window {
  key: RangeKey;
  granularity: Granularity;
  /** The equal-length window just before, for the "vs previous" deltas. */
  previous: Window | null;
}

/** The IST calendar date of an instant, as YYYY-MM-DD. */
export function istDate(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant an IST calendar day begins. */
function istDayStart(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) - IST_OFFSET_MS);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * "Last N days" means today and the N-1 whole days before it, in IST.
 * "All time" starts on the day of the first lead and picks a bucket size that
 * keeps the trend chart readable.
 */
export function resolveRange(
  key: RangeKey,
  now: Date,
  firstLeadAt: Date | null,
): StatsRange {
  const today = istDate(now);
  const to = istDayStart(addDays(today, 1));

  if (key === "all") {
    const firstDay = firstLeadAt && firstLeadAt < now ? istDate(firstLeadAt) : today;
    const from = istDayStart(firstDay);
    const spanDays = Math.round((to.getTime() - from.getTime()) / DAY_MS);
    const granularity: Granularity =
      spanDays <= 92 ? "day" : spanDays <= 730 ? "week" : "month";
    return { key, from, to, granularity, previous: null };
  }

  const days = Number(key);
  const from = istDayStart(addDays(today, -(days - 1)));
  return {
    key,
    from,
    to,
    granularity: "day",
    previous: { from: new Date(from.getTime() - days * DAY_MS), to: from },
  };
}

/** The bucket an instant falls in: its IST day, the Monday of its week, or its month. */
export function bucketKey(instant: Date, granularity: Granularity): string {
  const day = istDate(instant);
  if (granularity === "day") return day;
  if (granularity === "month") return day.slice(0, 7);

  const weekday = new Date(`${day}T00:00:00.000Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

function nextBucket(key: string, granularity: Granularity): string {
  if (granularity === "day") return addDays(key, 1);
  if (granularity === "week") return addDays(key, 7);

  const [year, month] = key.split("-").map(Number) as [number, number];
  // Date.UTC months are 0-based, so passing the 1-based month gives the next one.
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}

/** Every bucket in the range, oldest first, so quiet days still plot as zero. */
export function bucketKeys(range: StatsRange): string[] {
  const last = bucketKey(new Date(range.to.getTime() - 1), range.granularity);
  const keys = [bucketKey(range.from, range.granularity)];

  // Bounded: a decade of months is 120 buckets.
  while (keys[keys.length - 1] !== last && keys.length < 1000) {
    keys.push(nextBucket(keys[keys.length - 1] as string, range.granularity));
  }

  return keys;
}

export interface SeriesPoint {
  /** YYYY-MM-DD for a day or a week (its Monday), YYYY-MM for a month. */
  key: string;
  leadsAdded: number;
  conversations: number;
}

export interface AgentFigures {
  agentId: string;
  leadsAdded: number;
  conversations: number;
  interested: number;
  /** Leads now open or closed: the work started. */
  started: number;
  /** Rupees taken in their work updates. */
  deposits: number;
  /** Rupees earned on their leads closed in the range. */
  commission: number;
  /** Rupees they will earn when their open leads close. */
  commissionPending: number;
}

/** The previous period's figures the service counts with database queries. */
export interface PreviousCounts {
  leadsAdded: number;
  conversations: number;
  started: number;
  deposits: number;
}

export interface PreviousTotals extends PreviousCounts {
  commission: number;
}

export interface PlanSales {
  /** Leads on this plan whose work started in the range. */
  sold: number;
  /** What they were sold for, in rupees. */
  value: number;
}

export interface LeadStats {
  range: {
    key: RangeKey;
    granularity: Granularity;
    /** First and last IST day covered, both inclusive. */
    firstDay: string;
    lastDay: string;
  };
  totals: {
    leadsAdded: number;
    conversations: number;
    interested: number;
    /** Leads added in the range that are now open or closed. */
    started: number;
    /** Rupees taken in work updates logged in the range. */
    deposits: number;
    /** Rupees earned by agents on leads closed in the range. */
    commission: number;
    /** Rupees agents will earn when the leads open now close. Not tied to the range. */
    commissionPending: number;
    /** Leads whose work started in the range with a plan chosen. */
    plansSold: number;
    /** What those plans were sold for, in rupees. */
    salesValue: number;
  };
  previous: PreviousTotals | null;
  /** Plans sold in the range, by tier. Sums to plansSold and salesValue. */
  plans: Record<LeadPlanTier, PlanSales>;
  /** Leads added in the range, by their current status. Sums to leadsAdded. */
  statuses: StatusCounts;
  /** Visits and calls in the range, by what the owner said. Sums to conversations. */
  outcomes: StatusCounts;
  series: SeriesPoint[];
  /** Per assignee, for every agent who appears in either slice. */
  agents: AgentFigures[];
}

export function buildStats(input: {
  range: StatsRange;
  leads: LeadFact[];
  conversations: ActivityFact[];
  /** Work updates logged in the range; those without a deposit add nothing. */
  workUpdates: ActivityFact[];
  /** Every lead now open or closed: filtered here by when it opened or closed. */
  wonLeads: WonLeadFact[];
  previous: PreviousCounts | null;
}): LeadStats {
  const { range } = input;
  const series: SeriesPoint[] = bucketKeys(range).map((key) => ({
    key,
    leadsAdded: 0,
    conversations: 0,
  }));
  const byKey = new Map(series.map((point) => [point.key, point]));

  const statuses = emptyStatusCounts();
  const outcomes = emptyStatusCounts();
  const agents = new Map<string, AgentFigures>();
  const agent = (agentId: string): AgentFigures => {
    let figures = agents.get(agentId);
    if (!figures) {
      figures = {
        agentId,
        leadsAdded: 0,
        conversations: 0,
        interested: 0,
        started: 0,
        deposits: 0,
        commission: 0,
        commissionPending: 0,
      };
      agents.set(agentId, figures);
    }
    return figures;
  };

  for (const lead of input.leads) {
    const point = byKey.get(bucketKey(lead.createdAt, range.granularity));
    if (point) point.leadsAdded += 1;
    statuses[lead.status] += 1;

    const figures = agent(lead.agentId);
    figures.leadsAdded += 1;
    if (lead.status === "interested") figures.interested += 1;
    if (WORK_STATUSES.includes(lead.status)) figures.started += 1;
  }

  for (const activity of input.conversations) {
    const point = byKey.get(bucketKey(activity.createdAt, range.granularity));
    if (point) point.conversations += 1;
    outcomes[activity.outcome] += 1;
    agent(activity.agentId).conversations += 1;
  }

  let deposits = 0;
  for (const update of input.workUpdates) {
    const amount = update.depositAmount ?? 0;
    if (amount <= 0) continue;
    deposits += amount;
    agent(update.agentId).deposits += amount;
  }

  const plans = emptyPlanSales();
  let commission = 0;
  let commissionPending = 0;
  let previousCommission = 0;
  for (const lead of input.wonLeads) {
    // Deals from before plans existed, or agreed without one, earn nothing.
    if (!lead.plan) continue;
    const earned = commissionAmount(lead.plan);

    if (within(lead.openedAt, range)) {
      plans[lead.plan.tier].sold += 1;
      plans[lead.plan.tier].value += lead.plan.price;
    }

    if (lead.status === "closed") {
      if (within(lead.closedAt, range)) {
        commission += earned;
        agent(lead.agentId).commission += earned;
      }
      if (within(lead.closedAt, range.previous)) previousCommission += earned;
    } else if (lead.status === "open") {
      commissionPending += earned;
      agent(lead.agentId).commissionPending += earned;
    }
  }
  const sales = Object.values(plans);

  return {
    range: {
      key: range.key,
      granularity: range.granularity,
      firstDay: istDate(range.from),
      lastDay: istDate(new Date(range.to.getTime() - 1)),
    },
    totals: {
      leadsAdded: input.leads.length,
      conversations: input.conversations.length,
      interested: statuses.interested,
      started: statuses.open + statuses.closed,
      deposits,
      commission,
      commissionPending,
      plansSold: sales.reduce((sum, plan) => sum + plan.sold, 0),
      salesValue: sales.reduce((sum, plan) => sum + plan.value, 0),
    },
    previous: input.previous ? { ...input.previous, commission: previousCommission } : null,
    plans,
    statuses,
    outcomes,
    series,
    agents: [...agents.values()],
  };
}

function emptyPlanSales(): Record<LeadPlanTier, PlanSales> {
  return Object.fromEntries(LEAD_PLAN_TIERS.map((tier) => [tier, { sold: 0, value: 0 }])) as Record<
    LeadPlanTier,
    PlanSales
  >;
}

function within(instant: Date | null, window: Window | null): boolean {
  return instant !== null && window !== null && instant >= window.from && instant < window.to;
}
