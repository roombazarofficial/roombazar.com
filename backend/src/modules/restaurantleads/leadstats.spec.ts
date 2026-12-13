import {
  bucketKey,
  bucketKeys,
  buildStats,
  istDate,
  resolveRange,
} from "./leadstats";
import type { ActivityFact, LeadFact, WonLeadFact } from "src/domain/restaurantlead.entity";
import {
  advanceAmount,
  commissionAmount,
  type LeadPlanTerms,
  type LeadPlanTier,
} from "src/domain/leadplan.entity";
import { DEFAULT_PLANS } from "./defaultplans";

// 13 December 2026, 11:30 in India. A Sunday.
const NOW = new Date("2026-12-13T06:00:00.000Z");

describe("istDate", () => {
  it("rolls over at midnight India time, not UTC", () => {
    expect(istDate(new Date("2026-12-12T18:29:59.999Z"))).toBe("2026-12-12");
    expect(istDate(new Date("2026-12-12T18:30:00.000Z"))).toBe("2026-12-13");
  });
});

describe("resolveRange", () => {
  it("covers today and the six days before for the last 7 days", () => {
    const range = resolveRange("7", NOW, null);

    expect(range.from.toISOString()).toBe("2026-12-06T18:30:00.000Z"); // 7 Dec, 00:00 IST
    expect(range.to.toISOString()).toBe("2026-12-13T18:30:00.000Z"); // 14 Dec, 00:00 IST
    expect(range.granularity).toBe("day");
    expect(range.previous).toEqual({
      from: new Date("2026-11-29T18:30:00.000Z"),
      to: range.from,
    });
    expect(bucketKeys(range)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("gives 30 and 90 day ranges one bucket per day", () => {
    expect(bucketKeys(resolveRange("30", NOW, null))).toHaveLength(30);
    expect(bucketKeys(resolveRange("90", NOW, null))).toHaveLength(90);
  });

  it("starts all-time on the first lead's day and has no previous period", () => {
    const range = resolveRange("all", NOW, new Date("2026-12-03T10:00:00.000Z"));

    expect(range.previous).toBeNull();
    expect(range.granularity).toBe("day");
    expect(bucketKeys(range)[0]).toBe("2026-12-03");
    expect(bucketKeys(range)).toHaveLength(11);
  });

  it("is just today when there are no leads yet", () => {
    expect(bucketKeys(resolveRange("all", NOW, null))).toEqual(["2026-12-13"]);
  });

  it("switches to weeks, then months, as all-time grows", () => {
    const halfYear = resolveRange("all", NOW, new Date("2026-06-01T00:00:00.000Z"));
    expect(halfYear.granularity).toBe("week");
    // Weeks are keyed by their Monday; 13 Dec 2026 is a Sunday.
    expect(bucketKeys(halfYear).at(-1)).toBe("2026-12-07");

    const threeYears = resolveRange("all", NOW, new Date("2023-11-20T00:00:00.000Z"));
    expect(threeYears.granularity).toBe("month");
    expect(bucketKeys(threeYears)[0]).toBe("2023-11");
    expect(bucketKeys(threeYears).at(-1)).toBe("2026-12");
    expect(bucketKeys(threeYears)).toHaveLength(38);
  });
});

describe("bucketKey", () => {
  it("files Sunday under the Monday before it, Monday under itself", () => {
    expect(bucketKey(new Date("2026-12-13T06:00:00.000Z"), "week")).toBe("2026-12-07");
    expect(bucketKey(new Date("2026-12-14T06:00:00.000Z"), "week")).toBe("2026-12-14");
  });

  it("crosses the year boundary by month", () => {
    const range = resolveRange("all", new Date("2027-01-05T06:00:00.000Z"), new Date("2024-11-02T06:00:00.000Z"));
    const keys = bucketKeys(range);
    expect(keys.slice(-3)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});

describe("buildStats", () => {
  const lead = (agentId: string, status: LeadFact["status"], at: string): LeadFact => ({
    agentId,
    status,
    createdAt: new Date(at),
  });
  const talk = (agentId: string, outcome: ActivityFact["outcome"], at: string): ActivityFact => ({
    agentId,
    kind: "visit",
    outcome,
    depositAmount: null,
    createdAt: new Date(at),
  });
  const work = (agentId: string, depositAmount: number | null, at: string): ActivityFact => ({
    agentId,
    kind: "progress",
    outcome: "open",
    depositAmount,
    createdAt: new Date(at),
  });

  const stats = buildStats({
    range: resolveRange("7", NOW, null),
    leads: [
      lead("a", "interested", "2026-12-08T05:00:00.000Z"),
      lead("a", "open", "2026-12-12T19:00:00.000Z"), // 00:30 IST on the 13th
      lead("b", "pending", "2026-12-13T04:00:00.000Z"),
    ],
    conversations: [
      talk("a", "interested", "2026-12-08T06:00:00.000Z"),
      talk("a", "open", "2026-12-13T01:00:00.000Z"),
      talk("b", "notinterested", "2026-12-13T05:00:00.000Z"),
      talk("c", "pending", "2026-12-10T05:00:00.000Z"),
    ],
    workUpdates: [
      work("a", 5000, "2026-12-12T06:00:00.000Z"),
      work("b", 2500, "2026-12-13T05:30:00.000Z"),
      // Progress without money: counted nowhere.
      work("c", null, "2026-12-11T05:00:00.000Z"),
    ],
    wonLeads: [],
    previous: { leadsAdded: 1, conversations: 2, started: 0, deposits: 0 },
  });

  it("buckets by the India day", () => {
    const thirteenth = stats.series.find((point) => point.key === "2026-12-13");
    expect(thirteenth).toEqual({ key: "2026-12-13", leadsAdded: 2, conversations: 2 });
  });

  it("keeps every figure consistent with the totals", () => {
    const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

    expect(stats.totals).toEqual({
      leadsAdded: 3,
      conversations: 4,
      interested: 1,
      started: 1,
      deposits: 7500,
      commission: 0,
      commissionPending: 0,
      plansSold: 0,
      salesValue: 0,
    });
    expect(sum(stats.series.map((point) => point.leadsAdded))).toBe(3);
    expect(sum(stats.series.map((point) => point.conversations))).toBe(4);
    expect(sum(Object.values(stats.statuses))).toBe(3);
    expect(sum(Object.values(stats.outcomes))).toBe(4);
    expect(stats.outcomes).toEqual({ pending: 1, interested: 1, notinterested: 1, open: 1, closed: 0 });
  });

  it("credits each agent with their own leads, conversations and deposits", () => {
    const byAgent = Object.fromEntries(stats.agents.map((row) => [row.agentId, row]));

    const none = { commission: 0, commissionPending: 0 };
    expect(byAgent.a).toEqual({ agentId: "a", leadsAdded: 2, conversations: 2, interested: 1, started: 1, deposits: 5000, ...none });
    expect(byAgent.b).toEqual({ agentId: "b", leadsAdded: 1, conversations: 1, interested: 0, started: 0, deposits: 2500, ...none });
    // An agent with calls but no new leads still has a row.
    expect(byAgent.c).toEqual({ agentId: "c", leadsAdded: 0, conversations: 1, interested: 0, started: 0, deposits: 0, ...none });
  });

  it("counts closed leads as started too", () => {
    const finished = buildStats({
      range: resolveRange("7", NOW, null),
      leads: [
        lead("a", "open", "2026-12-09T05:00:00.000Z"),
        lead("a", "closed", "2026-12-10T05:00:00.000Z"),
        lead("a", "interested", "2026-12-11T05:00:00.000Z"),
      ],
      conversations: [],
      workUpdates: [],
      wonLeads: [],
      previous: null,
    });

    expect(finished.totals).toMatchObject({ leadsAdded: 3, interested: 1, started: 2, deposits: 0 });
  });

  it("reports the covered days in India time", () => {
    expect(stats.range).toEqual({
      key: "7",
      granularity: "day",
      firstDay: "2026-12-07",
      lastDay: "2026-12-13",
    });
    expect(stats.previous).toEqual({ leadsAdded: 1, conversations: 2, started: 0, deposits: 0, commission: 0 });
  });
});

describe("plans", () => {
  it("take 50% up front and pay the agent what was agreed", () => {
    const pay = (tier: LeadPlanTier) => ({
      price: DEFAULT_PLANS[tier].price,
      advance: advanceAmount(DEFAULT_PLANS[tier]),
      commission: commissionAmount(DEFAULT_PLANS[tier]),
    });

    expect(pay("silver")).toEqual({ price: 30_000, advance: 15_000, commission: 3_000 }); // 10%
    expect(pay("gold")).toEqual({ price: 40_000, advance: 20_000, commission: 9_000 }); // 10% + ₹5,000
    expect(pay("platinum")).toEqual({ price: 50_000, advance: 25_000, commission: 7_500 }); // 15%
  });

  it("round half-rupees rather than show paise", () => {
    expect(commissionAmount({ price: 33_333, commissionPercent: 15, commissionBonus: 0 })).toBe(5_000);
    expect(advanceAmount({ price: 33_333, advancePercent: 50 })).toBe(16_667);
  });

  it("keep every section of every plan filled in, and every line short", () => {
    for (const plan of Object.values(DEFAULT_PLANS)) {
      for (const lines of Object.values(plan.features)) {
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) expect(line.length).toBeLessThanOrEqual(160);
      }
    }
  });
});

describe("buildStats: plans sold and commission", () => {
  const terms = (tier: LeadPlanTier): LeadPlanTerms => ({
    ...DEFAULT_PLANS[tier],
    chosenAt: "2026-11-01T00:00:00.000Z",
  });
  const won = (
    agentId: string,
    status: "open" | "closed",
    plan: LeadPlanTerms | null,
    openedAt: string,
    closedAt: string | null = null,
  ): WonLeadFact => ({
    agentId,
    status,
    plan,
    openedAt: new Date(openedAt),
    closedAt: closedAt ? new Date(closedAt) : null,
  });

  // The week of 7 to 13 December; the previous week is 30 November to 6 December.
  const stats = buildStats({
    range: resolveRange("7", NOW, null),
    leads: [],
    conversations: [],
    workUpdates: [],
    wonLeads: [
      // Sold and finished this week: a sale, and commission earned.
      won("a", "closed", terms("gold"), "2026-12-08T05:00:00.000Z", "2026-12-12T05:00:00.000Z"),
      // Sold last month, finished this week: commission now, the sale was then.
      won("a", "closed", terms("silver"), "2026-11-10T05:00:00.000Z", "2026-12-10T05:00:00.000Z"),
      // Sold this week and still being built: a sale, commission pending.
      won("b", "open", terms("platinum"), "2026-12-09T05:00:00.000Z"),
      // Open since last month: pending only.
      won("b", "open", terms("silver"), "2026-11-20T05:00:00.000Z"),
      // Finished in the previous week: that week's commission.
      won("c", "closed", terms("platinum"), "2026-11-25T05:00:00.000Z", "2026-12-02T05:00:00.000Z"),
      // Agreed without a plan: counted nowhere.
      won("c", "open", null, "2026-12-11T05:00:00.000Z"),
    ],
    previous: { leadsAdded: 0, conversations: 0, started: 0, deposits: 0 },
  });

  it("counts a plan as sold in the week its work started", () => {
    expect(stats.plans).toEqual({
      silver: { sold: 0, value: 0 },
      gold: { sold: 1, value: 40_000 },
      platinum: { sold: 1, value: 50_000 },
    });
    expect(stats.totals).toMatchObject({ plansSold: 2, salesValue: 90_000 });
  });

  it("earns commission in the week the work finished, and shows open work as pending", () => {
    expect(stats.totals).toMatchObject({ commission: 9_000 + 3_000, commissionPending: 7_500 + 3_000 });
    expect(stats.previous).toMatchObject({ commission: 7_500 });
  });

  it("credits the commission to the agent the lead is assigned to", () => {
    const byAgent = Object.fromEntries(stats.agents.map((row) => [row.agentId, row]));

    expect(byAgent.a).toMatchObject({ commission: 12_000, commissionPending: 0 });
    expect(byAgent.b).toMatchObject({ commission: 0, commissionPending: 10_500 });
    // Nothing of c's falls in this week.
    expect(byAgent.c).toBeUndefined();
  });
});
