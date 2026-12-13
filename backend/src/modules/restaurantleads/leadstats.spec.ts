import {
  bucketKey,
  bucketKeys,
  buildStats,
  istDate,
  resolveRange,
} from "./leadstats";
import type { ActivityFact, LeadFact } from "src/domain/restaurantlead.entity";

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
    previous: { leadsAdded: 1, conversations: 2, started: 0, deposits: 0 },
  });

  it("buckets by the India day", () => {
    const thirteenth = stats.series.find((point) => point.key === "2026-12-13");
    expect(thirteenth).toEqual({ key: "2026-12-13", leadsAdded: 2, conversations: 2 });
  });

  it("keeps every figure consistent with the totals", () => {
    const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

    expect(stats.totals).toEqual({ leadsAdded: 3, conversations: 4, interested: 1, started: 1, deposits: 7500 });
    expect(sum(stats.series.map((point) => point.leadsAdded))).toBe(3);
    expect(sum(stats.series.map((point) => point.conversations))).toBe(4);
    expect(sum(Object.values(stats.statuses))).toBe(3);
    expect(sum(Object.values(stats.outcomes))).toBe(4);
    expect(stats.outcomes).toEqual({ pending: 1, interested: 1, notinterested: 1, open: 1, closed: 0 });
  });

  it("credits each agent with their own leads, conversations and deposits", () => {
    const byAgent = Object.fromEntries(stats.agents.map((row) => [row.agentId, row]));

    expect(byAgent.a).toEqual({ agentId: "a", leadsAdded: 2, conversations: 2, interested: 1, started: 1, deposits: 5000 });
    expect(byAgent.b).toEqual({ agentId: "b", leadsAdded: 1, conversations: 1, interested: 0, started: 0, deposits: 2500 });
    // An agent with calls but no new leads still has a row.
    expect(byAgent.c).toEqual({ agentId: "c", leadsAdded: 0, conversations: 1, interested: 0, started: 0, deposits: 0 });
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
    expect(stats.previous).toEqual({ leadsAdded: 1, conversations: 2, started: 0, deposits: 0 });
  });
});
