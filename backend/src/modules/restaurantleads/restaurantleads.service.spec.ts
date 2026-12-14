import { ConfigService } from "@nestjs/config";
import type { User } from "src/domain/user.entity";
import type {
  ActivityFact,
  LeadFact,
  RestaurantLead,
  RestaurantLeadActivity,
  RestaurantLeadActivityKind,
  RestaurantLeadStatus,
  WonLeadFact,
} from "src/domain/restaurantlead.entity";
import type { LeadPlan } from "src/domain/leadplan.entity";
import type {
  LeadPlanPatch,
  LeadPlansRepository,
  NewLeadPlan,
} from "src/persistence/ports/leadplans.repository";
import {
  emptyStatusCounts,
  type AddRestaurantLeadActivityInput,
  type CreateRestaurantLeadInput,
  type LeadStatsScope,
  type RecordProgressInput,
  type RestaurantLeadCriteria,
  type RestaurantLeadPatch,
  type RestaurantLeadsRepository,
  type StatusCounts,
} from "src/persistence/ports/restaurantleads.repository";
import type { UsersRepository } from "src/persistence/ports/users.repository";
import type { AuthRepository } from "src/persistence/ports/auth.repository";
import type { ReportsRepository } from "src/persistence/ports/reports.repository";
import { RestaurantLeadsService } from "./restaurantleads.service";
import { LeadPlansService } from "./leadplans.service";
import { DEFAULT_PLANS } from "./defaultplans";
import { createLeadSchema, updateLeadSchema, updatePlanSchema } from "./dto/restaurantleads.dto";

/*
  The access rules and lead lifecycle, against in-memory repositories. The
  Prisma adapter is a thin mapping; the rules that matter live in the service.
*/

let sequence = 0;
const nextId = () => (++sequence).toString(16).padStart(24, "0");

class FakeLeads implements RestaurantLeadsRepository {
  leads: RestaurantLead[] = [];
  activities: RestaurantLeadActivity[] = [];

  async create(input: CreateRestaurantLeadInput) {
    const now = new Date().toISOString();
    const lead: RestaurantLead = {
      ...input,
      id: nextId(),
      lastActivityAt: now,
      workProgress: 0,
      depositTotal: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.leads.push(lead);
    return lead;
  }
  // Copies, as a database would return: the service must not rely on aliasing.
  async findById(id: string) {
    const lead = this.leads.find((row) => row.id === id);
    return lead ? { ...lead } : null;
  }
  async findByContactPhone(phone: string) {
    return this.leads.find((lead) => lead.contactPhone === phone) ?? null;
  }
  async list(criteria: RestaurantLeadCriteria) {
    const items = this.leads.filter(
      (lead) =>
        (!criteria.agentId || lead.agentId === criteria.agentId) &&
        (!criteria.status || lead.status === criteria.status),
    );
    return { items, page: 1, pageSize: 25, totalItems: items.length, totalPages: 1 };
  }
  async update(id: string, patch: RestaurantLeadPatch) {
    const lead = this.leads.find((row) => row.id === id);
    if (!lead) throw new Error("missing");
    Object.assign(lead, patch);
    return lead;
  }
  async delete(id: string) {
    this.leads = this.leads.filter((lead) => lead.id !== id);
    this.activities = this.activities.filter((activity) => activity.leadId !== id);
  }
  async countByStatus(agentId?: string) {
    const counts = emptyStatusCounts();
    for (const lead of this.leads) if (!agentId || lead.agentId === agentId) counts[lead.status] += 1;
    return counts;
  }
  async countFollowUpsDue() {
    return 0;
  }
  async countByAgent() {
    const map = new Map<string, StatusCounts>();
    for (const lead of this.leads) {
      const counts = map.get(lead.agentId) ?? emptyStatusCounts();
      counts[lead.status] += 1;
      map.set(lead.agentId, counts);
    }
    return map;
  }
  async addActivity(input: AddRestaurantLeadActivityInput) {
    const activity: RestaurantLeadActivity = {
      ...input,
      progress: input.progress ?? null,
      depositAmount: input.depositAmount ?? null,
      paymentMethod: input.paymentMethod ?? null,
      receiptUrl: input.receiptUrl ?? null,
      id: nextId(),
      createdAt: new Date().toISOString(),
    };
    this.activities.push(activity);
    return activity;
  }
  async recordProgress(input: RecordProgressInput) {
    const activity = await this.addActivity(input.activity);
    const lead = this.leads.find((row) => row.id === input.activity.leadId);
    if (!lead) throw new Error("missing");
    Object.assign(lead, input.patch, { depositTotal: lead.depositTotal + input.depositIncrement });
    return { lead: { ...lead }, activity };
  }
  async listActivities(leadId: string) {
    return this.activities.filter((activity) => activity.leadId === leadId);
  }
  private inScope(row: { agentId: string; createdAt: string }, scope: LeadStatsScope) {
    const at = new Date(row.createdAt);
    return (!scope.agentId || row.agentId === scope.agentId) && at >= scope.from && at < scope.to;
  }
  async leadFacts(scope: LeadStatsScope): Promise<LeadFact[]> {
    return this.leads
      .filter((lead) => this.inScope(lead, scope))
      .map((lead) => ({ agentId: lead.agentId, status: lead.status, createdAt: new Date(lead.createdAt) }));
  }
  async activityFacts(scope: LeadStatsScope, kinds: RestaurantLeadActivityKind[]): Promise<ActivityFact[]> {
    return this.activities
      .filter((activity) => kinds.includes(activity.kind) && this.inScope(activity, scope))
      .map((activity) => ({ ...activity, createdAt: new Date(activity.createdAt) }));
  }
  async countLeads(scope: LeadStatsScope, statuses?: RestaurantLeadStatus[]) {
    return this.leads.filter((lead) => this.inScope(lead, scope) && (!statuses || statuses.includes(lead.status)))
      .length;
  }
  async countActivities(scope: LeadStatsScope, kinds: RestaurantLeadActivityKind[]) {
    return (await this.activityFacts(scope, kinds)).length;
  }
  async sumDeposits(scope: LeadStatsScope) {
    const updates = await this.activityFacts(scope, ["progress"]);
    return updates.reduce((sum, update) => sum + (update.depositAmount ?? 0), 0);
  }
  async firstLeadAt() {
    return this.leads[0] ? new Date(this.leads[0].createdAt) : null;
  }
  async wonLeadFacts(agentId?: string): Promise<WonLeadFact[]> {
    return this.leads
      .filter((lead) => (!agentId || lead.agentId === agentId) && ["open", "closed"].includes(lead.status))
      .map((lead) => ({
        agentId: lead.agentId,
        status: lead.status,
        plan: lead.plan,
        openedAt: lead.openedAt ? new Date(lead.openedAt) : null,
        closedAt: lead.closedAt ? new Date(lead.closedAt) : null,
      }));
  }
}

/** Deep copies in and out, as a database would: the defaults must never be mutated. */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

class FakeLeadPlans implements LeadPlansRepository {
  plans: LeadPlan[] = [];
  creates = 0;

  async list() {
    return clone(this.plans);
  }
  async createIfMissing(plan: NewLeadPlan) {
    this.creates += 1;
    if (this.plans.some((row) => row.tier === plan.tier)) return;
    const now = new Date().toISOString();
    this.plans.push({ ...clone(plan), id: nextId(), createdAt: now, updatedAt: now });
  }
  async update(id: string, patch: LeadPlanPatch) {
    const plan = this.plans.find((row) => row.id === id);
    if (!plan) throw new Error("missing");
    Object.assign(plan, clone(patch), { updatedAt: new Date().toISOString() });
    return clone(plan);
  }
}

function person(role: User["role"], name: string, overrides: Partial<User> = {}): User {
  const now = new Date().toISOString();
  return {
    id: nextId(),
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    emailVerifiedAt: now,
    passwordHash: "x",
    phone: null,
    phoneVerifiedAt: null,
    name,
    avatarUrl: null,
    role,
    trustLevel: "verified",
    verifications: ["email"],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...overrides,
  };
}

class FakeUsers implements UsersRepository {
  constructor(public users: User[]) {}
  async findById(id: string) {
    return this.users.find((user) => user.id === id) ?? null;
  }
  async findByEmail(email: string) {
    return this.users.find((user) => user.email === email) ?? null;
  }
  async findByPhone(phone: string) {
    return this.users.find((user) => user.phone === phone) ?? null;
  }
  async findManyByIds(ids: string[]) {
    return new Map(this.users.filter((user) => ids.includes(user.id)).map((user) => [user.id, user]));
  }
  async findForAdmin() {
    return { items: this.users, page: 1, pageSize: 25, totalItems: this.users.length, totalPages: 1 };
  }
  async countByRole(role: User["role"]) {
    return this.users.filter((user) => user.role === role).length;
  }
  async findByRole(role: User["role"]) {
    return this.users.filter((user) => user.role === role && !user.deletedAt);
  }
  async create(user: User) {
    const created = { ...user, id: nextId() };
    this.users.push(created);
    return created;
  }
  async update(id: string, patch: Partial<User>) {
    const user = this.users.find((row) => row.id === id);
    if (!user) throw new Error("missing");
    Object.assign(user, patch);
    return user;
  }
  async setTrustLevel(id: string, trustLevel: User["trustLevel"]) {
    return this.update(id, { trustLevel });
  }
  async softDelete(id: string) {
    await this.update(id, { deletedAt: new Date().toISOString() });
  }
}

const CLOUD = "demo-cloud";
const upload = (folder: string, folderUser: string, file: string) =>
  `https://res.cloudinary.com/${CLOUD}/image/upload/v1765600000/roombazar/${folder}/${folderUser}/${file}`;
const photo = (folderUser: string) => upload("leads", folderUser, "8f14e45f-ceea-467f-a0e6-7a0d3b1e2c11.jpg");
const documentFile = (folderUser: string, n = 1) =>
  upload("lead-documents", folderUser, `0c1b9a2e-5d4f-4e3a-9b8c-00000000000${n}.pdf`);
const receipt = (folderUser: string) => upload("lead-receipts", folderUser, "a3d5c7e9-1b2d-4f6a-8c0e-2f4a6c8e0a1b.jpg");

function setup() {
  const superadmin = person("superadmin", "Root");
  const leadAdmin = person("leadadmin", "Lead Admin");
  const asha = person("agent", "Asha");
  const ravi = person("agent", "Ravi");
  const idle = person("agent", "Idle Agent");
  const users = new FakeUsers([superadmin, leadAdmin, asha, ravi, idle]);
  const leads = new FakeLeads();
  const revoked: string[] = [];
  const auth = { revokeAllForUser: async (id: string) => void revoked.push(id) } as unknown as AuthRepository;
  const audits: string[] = [];
  const reports = {
    recordAction: async (action: { note: string }) => {
      audits.push(action.note);
      return action;
    },
  } as unknown as ReportsRepository;
  const config = new ConfigService({
    CLOUDINARY_CLOUD_NAME: CLOUD,
    CLOUDINARY_API_KEY: "key",
    CLOUDINARY_API_SECRET: "secret",
  });
  const planStore = new FakeLeadPlans();
  const plans = new LeadPlansService(planStore, users);
  const service = new RestaurantLeadsService(leads, users, auth, reports, config, plans);

  return { service, plans, planStore, leads, users, superadmin, leadAdmin, asha, ravi, idle, revoked, audits };
}

const newLead = (body: Record<string, unknown>) => createLeadSchema.parse(body);

describe("RestaurantLeadsService", () => {
  describe("creating leads", () => {
    it("needs nothing but the restaurant name", async () => {
      const { service, asha } = setup();

      const lead = await service.create(asha, newLead({ restaurantName: "Sharma Dhaba", ownerName: "", contactPhone: "" }));

      expect(lead).toMatchObject({
        restaurantName: "Sharma Dhaba",
        agentId: asha.id,
        ownerName: null,
        contactPhone: null,
        city: null,
        restaurantType: null,
        photoUrls: [],
        documents: [],
        status: "pending",
        workProgress: 0,
        depositTotal: 0,
        plan: null,
      });
    });

    it("stores numbers as ten digits however they were typed", () => {
      expect(newLead({ restaurantName: "A1", contactPhone: "+91 98765-43210" }).contactPhone).toBe("9876543210");
      expect(newLead({ restaurantName: "A1", contactPhone: "098765 43210" }).contactPhone).toBe("9876543210");
      expect(() => newLead({ restaurantName: "A1", contactPhone: "12345" })).toThrow();
    });

    it("refuses a number another lead already has, naming who has it", async () => {
      const { service, asha, ravi } = setup();
      await service.create(asha, newLead({ restaurantName: "Spice Hub", contactPhone: "9876543210" }));

      await expect(
        service.create(ravi, newLead({ restaurantName: "Spice Hub 2", contactPhone: "9876543210" })),
      ).rejects.toMatchObject({ response: { fields: { contactPhone: expect.stringContaining("Asha") } } });
    });

    it("records the first visit when the lead is saved with an answer", async () => {
      const { service, leads, asha } = setup();

      const lead = await service.create(asha, newLead({ restaurantName: "Cafe 9", status: "interested", notes: "Owner keen" }));

      expect(leads.activities).toEqual([
        expect.objectContaining({ leadId: lead.id, kind: "visit", outcome: "interested", note: "Owner keen" }),
      ]);
    });

    it("lets a lead admin assign to an active agent but not a deactivated one", async () => {
      const { service, leadAdmin, ravi, users } = setup();

      const lead = await service.create(leadAdmin, newLead({ restaurantName: "Ravi's", agentId: ravi.id }));
      expect(lead.agentId).toBe(ravi.id);

      await users.setTrustLevel(ravi.id, "restricted");
      await expect(
        service.create(leadAdmin, newLead({ restaurantName: "Nope", agentId: ravi.id })),
      ).rejects.toMatchObject({ response: { fields: { agentId: "Pick an active agent" } } });
    });

    it("ignores an agent's attempt to assign a lead to someone else", async () => {
      const { service, asha, ravi } = setup();

      const lead = await service.create(asha, newLead({ restaurantName: "Mine", agentId: ravi.id }));

      expect(lead.agentId).toBe(asha.id);
    });

    it("accepts only photos uploaded to the lead folder of our cloud", async () => {
      const { service, asha } = setup();

      const lead = await service.create(asha, newLead({ restaurantName: "Pics", photoUrls: [photo(asha.id)] }));
      expect(lead.photoUrls).toEqual([photo(asha.id)]);

      await expect(
        service.create(asha, newLead({ restaurantName: "Bad", photoUrls: ["https://example.com/a.jpg"] })),
      ).rejects.toMatchObject({ response: { fields: { photoUrls: expect.any(String) } } });
    });
  });

  describe("who sees what", () => {
    it("shows an agent only their own leads, whatever filter they send", async () => {
      const { service, asha, ravi, leadAdmin } = setup();
      await service.create(asha, newLead({ restaurantName: "Asha 1" }));
      await service.create(ravi, newLead({ restaurantName: "Ravi 1" }));

      const own = await service.list(asha, { page: 1, pageSize: 25, agentId: ravi.id });
      expect(own.items.map((lead) => lead.restaurantName)).toEqual(["Asha 1"]);

      const all = await service.list(leadAdmin, { page: 1, pageSize: 25 });
      expect(all.items).toHaveLength(2);
      expect(all.items[0]).toMatchObject({ agentName: "Asha" });
    });

    it("treats another agent's lead as not found", async () => {
      const { service, asha, ravi, superadmin } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Private" }));

      await expect(service.detail(ravi, lead.id)).rejects.toMatchObject({ status: 404 });
      await expect(service.update(ravi, lead.id, { notes: "x" })).rejects.toMatchObject({ status: 404 });
      await expect(service.detail(superadmin, lead.id)).resolves.toBeTruthy();
    });

    it("lets only lead admins delete or reassign", async () => {
      const { service, asha, ravi, leadAdmin } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Keep" }));

      await expect(service.remove(asha, lead.id)).rejects.toMatchObject({ status: 403 });
      await expect(service.update(asha, lead.id, { agentId: ravi.id })).rejects.toMatchObject({ status: 403 });

      await expect(service.update(leadAdmin, lead.id, { agentId: ravi.id })).resolves.toMatchObject({ agentId: ravi.id });
      await service.remove(leadAdmin, lead.id);
      await expect(service.detail(leadAdmin, lead.id)).rejects.toMatchObject({ status: 404 });
    });
  });

  describe("updating a lead", () => {
    it("keeps a follow-up date on a lead that is still pending", async () => {
      const { service, asha } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Later" }));

      const { lead: after } = await service.addActivity(asha, lead.id, {
        kind: "call",
        outcome: "pending",
        note: "Owner travelling, call back",
        nextFollowUpAt: new Date("2026-12-18T06:30:00.000Z"),
      });

      expect(after).toMatchObject({ status: "pending", nextFollowUpAt: "2026-12-18T06:30:00.000Z" });
    });

    it("stamps when the work starts and ends, and drops the follow-up at the end", async () => {
      const { service, asha } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Win" }));
      const { lead: started } = await service.addActivity(asha, lead.id, {
        kind: "visit",
        outcome: "open",
        note: "Signed, starting Monday",
        nextFollowUpAt: new Date("2026-12-18T06:30:00.000Z"),
      });
      expect(started).toMatchObject({ status: "open", closedAt: null });
      expect(started.openedAt).not.toBeNull();
      expect(started.nextFollowUpAt).not.toBeNull();

      const { lead: finished } = await service.addActivity(asha, lead.id, {
        kind: "visit",
        outcome: "closed",
        note: "All done",
      });

      expect(finished).toMatchObject({ status: "closed", nextFollowUpAt: null, openedAt: started.openedAt });
      expect(finished.closedAt).not.toBeNull();
    });

    it("forgets the not-interested reason once the owner comes round", async () => {
      const { service, asha } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Turnaround" }));
      await service.addActivity(asha, lead.id, {
        kind: "visit",
        outcome: "notinterested",
        note: "Busy season",
        notInterestedReason: "Already on another platform",
      });

      const { lead: after } = await service.addActivity(asha, lead.id, {
        kind: "call",
        outcome: "interested",
        note: "Wants a demo",
      });

      expect(after.notInterestedReason).toBeNull();
    });

    it("writes a status change from the edit form into the history", async () => {
      const { service, leads, asha } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Edited" }));

      await service.update(asha, lead.id, updateLeadSchema.parse({ status: "interested" }));

      expect(leads.activities).toEqual([
        expect.objectContaining({ kind: "note", outcome: "interested", note: "Status changed from Pending to Interested." }),
      ]);
    });
  });

  describe("documents", () => {
    it("accepts only files uploaded to the documents folder", async () => {
      const { service, asha } = setup();

      const lead = await service.create(
        asha,
        newLead({ restaurantName: "Papers", documents: [{ kind: "fssai", url: documentFile(asha.id), name: "FSSAI.pdf" }] }),
      );
      expect(lead.documents).toEqual([
        expect.objectContaining({ kind: "fssai", name: "FSSAI.pdf", uploadedById: asha.id }),
      ]);

      // A photo is not a document, and a stranger's link is neither.
      for (const url of [photo(asha.id), "https://example.com/gst.pdf"]) {
        await expect(
          service.create(asha, newLead({ restaurantName: "Bad", documents: [{ kind: "gst", url, name: "GST" }] })),
        ).rejects.toMatchObject({ response: { fields: { documents: expect.any(String) } } });
      }
    });

    it("remembers who uploaded each document across edits", async () => {
      const { service, asha, leadAdmin } = setup();
      const first = { kind: "menu" as const, url: documentFile(asha.id, 1), name: "Menu" };
      const lead = await service.create(asha, newLead({ restaurantName: "Kept", documents: [first] }));

      const updated = await service.update(
        leadAdmin,
        lead.id,
        updateLeadSchema.parse({
          documents: [first, { kind: "agreement", url: documentFile(leadAdmin.id, 2), name: "Signed agreement" }],
        }),
      );

      expect(updated.documents.map((document) => [document.name, document.uploadedById])).toEqual([
        ["Menu", asha.id],
        ["Signed agreement", leadAdmin.id],
      ]);
    });
  });

  describe("work updates", () => {
    async function openLead() {
      const context = setup();
      const lead = await context.service.create(context.asha, newLead({ restaurantName: "Project", status: "open" }));
      return { ...context, lead };
    }

    it("are only for open leads", async () => {
      const { service, asha } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Not yet", status: "interested" }));

      await expect(service.addProgress(asha, lead.id, { progress: 10 })).rejects.toMatchObject({ status: 400 });
    });

    it("need a payment method for a deposit, and a receipt for card or UPI", async () => {
      const { service, asha, lead } = await openLead();

      await expect(service.addProgress(asha, lead.id, { progress: 20, depositAmount: 5000 })).rejects.toMatchObject({
        response: { fields: { paymentMethod: expect.any(String) } },
      });
      await expect(
        service.addProgress(asha, lead.id, { progress: 20, depositAmount: 5000, paymentMethod: "upi" }),
      ).rejects.toMatchObject({ response: { fields: { receiptUrl: "Upload the UPI receipt" } } });
      // A photo of the shop is not a receipt.
      await expect(
        service.addProgress(asha, lead.id, {
          progress: 20,
          depositAmount: 5000,
          paymentMethod: "card",
          receiptUrl: photo(asha.id),
        }),
      ).rejects.toMatchObject({ response: { fields: { receiptUrl: expect.any(String) } } });

      await expect(
        service.addProgress(asha, lead.id, { progress: 20, depositAmount: 5000, paymentMethod: "cash" }),
      ).resolves.toBeTruthy();
    });

    it("keep the latest progress and add the deposits up", async () => {
      const { service, leads, asha, leadAdmin, lead } = await openLead();

      await service.addProgress(asha, lead.id, { progress: 30, depositAmount: 2000, paymentMethod: "cash" });
      const { lead: after, activity } = await service.addProgress(asha, lead.id, {
        progress: 60,
        depositAmount: 3000,
        paymentMethod: "upi",
        receiptUrl: receipt(asha.id),
        note: "Second instalment",
      });

      expect(after).toMatchObject({ status: "open", workProgress: 60, depositTotal: 5000 });
      expect(activity).toMatchObject({
        kind: "progress",
        progress: 60,
        depositAmount: 3000,
        paymentMethod: "upi",
        receiptUrl: receipt(asha.id),
      });
      // Progress alone, with no money taken, still lands in the history.
      await service.addProgress(asha, lead.id, { progress: 70, paymentMethod: "card" });
      expect(leads.activities.filter((row) => row.kind === "progress").map((row) => row.depositAmount)).toEqual([
        2000,
        3000,
        null,
      ]);

      const stats = await service.stats(leadAdmin, { range: "7" });
      expect(stats.totals.deposits).toBe(5000);
    });

    it("close the lead only at 100%", async () => {
      const { service, asha, lead } = await openLead();

      await expect(service.addProgress(asha, lead.id, { progress: 80, close: true })).rejects.toMatchObject({
        response: { fields: { progress: expect.any(String) } },
      });

      const { lead: done } = await service.addProgress(asha, lead.id, { progress: 100, close: true });
      expect(done).toMatchObject({ status: "closed", workProgress: 100 });
      expect(done.closedAt).not.toBeNull();
    });
  });

  describe("plans", () => {
    /** The edit form sends the whole plan; this is Gold as it is, with changes. */
    async function goldWith(plans: LeadPlansService, changes: Record<string, unknown>) {
      const gold = await plans.find("gold");
      return updatePlanSchema.parse({
        name: gold.name,
        tagline: gold.tagline,
        badge: gold.badge,
        price: gold.price,
        advancePercent: gold.advancePercent,
        commissionPercent: gold.commissionPercent,
        commissionBonus: gold.commissionBonus,
        monthlyPrice: gold.monthlyPrice,
        features: gold.features,
        ...changes,
      });
    }

    it("start as Silver, Gold and Platinum, created once on first read", async () => {
      const { plans, planStore } = setup();

      const first = await plans.list();
      await plans.list();

      expect(first.map((plan) => [plan.name, plan.price])).toEqual([
        ["Silver", 5_000],
        ["Gold", 15_000],
        ["Platinum", 20_000],
      ]);
      expect(first.every((plan) => plan.advancePercent === 50)).toBe(true);
      expect(planStore.plans).toHaveLength(3);
      expect(planStore.creates).toBe(3);
    });

    it("follow new default content until a lead admin edits them", async () => {
      const { plans, planStore, leadAdmin } = setup();
      await plans.list();

      // Stored before the defaults changed: one untouched, one edited by an admin.
      const silver = planStore.plans.find((plan) => plan.tier === "silver")!;
      silver.features.website = ["Old default line"];
      const gold = planStore.plans.find((plan) => plan.tier === "gold")!;
      gold.features.website = ["Written by the admin"];
      gold.updatedById = leadAdmin.id;

      const [freshSilver, keptGold] = (await plans.list()) as [LeadPlan, LeadPlan, LeadPlan];

      expect(freshSilver.features.website).toEqual(DEFAULT_PLANS.silver.features.website);
      expect(freshSilver.updatedById).toBeNull();
      expect(keptGold.features.website).toEqual(["Written by the admin"]);
    });

    it("are edited by a lead admin, and say who edited them", async () => {
      const { plans, leadAdmin } = setup();

      const updated = await plans.update(
        leadAdmin,
        "gold",
        await goldWith(plans, { price: 45_000, features: { website: ["Custom design", "  ", ""], seo: [], marketing: [], deployment: [], management: [] } }),
      );

      expect(updated).toMatchObject({ price: 45_000, updatedById: leadAdmin.id, updatedByName: "Lead Admin" });
      // Blank lines are dropped; an empty section stays empty.
      expect(updated.features.website).toEqual(["Custom design"]);
      expect(updated.features.seo).toEqual([]);
      await expect(plans.update(leadAdmin, "diamond", await goldWith(plans, {}))).rejects.toMatchObject({ status: 404 });
    });

    it("refuse a commission bigger than the price, and endless lists", async () => {
      const { plans } = setup();
      const gold = await goldWith(plans, {});

      expect(() => updatePlanSchema.parse({ ...gold, price: 4_000, commissionBonus: 5_000 })).toThrow(
        "The commission cannot be more than the price",
      );
      const many = Array.from({ length: 26 }, (_, n) => `Line ${n + 1}`);
      const tooMany = updatePlanSchema.safeParse({
        ...gold,
        features: { website: many, seo: [], marketing: [], deployment: [], management: [] },
      });
      expect(tooMany.success).toBe(false);
    });

    it("keep a lead on the terms it was sold on when the plan is edited", async () => {
      const { service, plans, asha, leadAdmin } = setup();
      const sold = await service.create(asha, newLead({ restaurantName: "Early", planTier: "gold" }));
      expect(sold.plan).toMatchObject({ tier: "gold", price: 15_000, commissionPercent: 10, commissionBonus: 5_000, monthlyPrice: 5_000 });

      await plans.update(leadAdmin, "gold", await goldWith(plans, { price: 18_000 }));

      // Saving the edit form again sends the same plan: the old terms stay.
      const resaved = await service.update(asha, sold.id, updateLeadSchema.parse({ planTier: "gold", notes: "Menu received" }));
      expect(resaved.plan?.price).toBe(15_000);
      const later = await service.create(asha, newLead({ restaurantName: "Later", planTier: "gold" }));
      expect(later.plan?.price).toBe(18_000);
    });

    it("can be picked by the agent until the work starts, then only a lead admin changes it", async () => {
      const { service, leads, asha, leadAdmin } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Deal" }));

      await service.update(asha, lead.id, updateLeadSchema.parse({ planTier: "silver" }));
      await service.update(asha, lead.id, updateLeadSchema.parse({ planTier: "gold", status: "open" }));

      await expect(
        service.update(asha, lead.id, updateLeadSchema.parse({ planTier: "platinum" })),
      ).rejects.toMatchObject({ status: 403 });
      await expect(service.update(asha, lead.id, updateLeadSchema.parse({ planTier: "" }))).rejects.toMatchObject({
        status: 403,
      });

      const fixed = await service.update(leadAdmin, lead.id, updateLeadSchema.parse({ planTier: "platinum" }));
      expect(fixed.plan?.tier).toBe("platinum");
      expect(leads.activities.map((activity) => activity.note)).toEqual([
        "Plan set to Silver, ₹5,000.",
        "Status changed from Pending to Open.",
        "Plan changed from Silver to Gold, ₹15,000.",
        "Plan changed from Gold to Platinum, ₹20,000.",
      ]);
    });

    it("can still be added by the agent to open work that has none", async () => {
      const { service, asha } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Open, no plan", status: "open" }));

      const updated = await service.update(asha, lead.id, updateLeadSchema.parse({ planTier: "silver" }));

      expect(updated.plan?.tier).toBe("silver");
    });

    it("pay the commission when the lead closes, and show it pending until then", async () => {
      const { service, asha, leadAdmin } = setup();
      const lead = await service.create(asha, newLead({ restaurantName: "Commission", status: "open", planTier: "gold" }));

      const before = await service.stats(leadAdmin, { range: "7" });
      expect(before.totals).toMatchObject({ commission: 0, commissionPending: 6_500, plansSold: 1, salesValue: 15_000 });
      expect(before.plans.gold).toEqual({ sold: 1, value: 15_000 });

      await service.addProgress(asha, lead.id, { progress: 100, close: true });

      const after = await service.stats(leadAdmin, { range: "7" });
      expect(after.totals).toMatchObject({ commission: 6_500, commissionPending: 0 });
      expect(after.agents?.find((row) => row.id === asha.id)).toMatchObject({ commission: 6_500, commissionPending: 0 });
      // An agent sees their own.
      const own = await service.stats(asha, { range: "7" });
      expect(own.totals.commission).toBe(6_500);
    });
  });

  describe("uploads", () => {
    it("signs each kind of file into its own folder", () => {
      const { service, asha } = setup();

      expect(service.uploadSignature(asha, "photo")).toMatchObject({ folder: `roombazar/leads/${asha.id}` });
      const receiptUpload = service.uploadSignature(asha, "receipt");
      expect(receiptUpload.folder).toBe(`roombazar/lead-receipts/${asha.id}`);
      expect(receiptUpload.allowedFormats).toContain("pdf");
    });
  });

  describe("team accounts", () => {
    it("creates a verified agent who can be deactivated and is signed out at once", async () => {
      const { service, leadAdmin, revoked, audits } = setup();

      const agent = await service.createTeamMember(leadAdmin, "agent", {
        name: "New Agent",
        email: "new.agent@example.com",
        phone: "9876500000",
        password: "secret1",
      });
      expect(agent).toMatchObject({ role: "agent", active: true, publicPhone: "9876500000" });

      const off = await service.updateTeamMember(leadAdmin, "agent", agent.id, { active: false });
      expect(off.active).toBe(false);
      expect(revoked).toEqual([agent.id]);
      expect(audits).toEqual(["Created field agent account", "Field agent deactivated"]);
    });

    it("refuses an email that already has an account", async () => {
      const { service, superadmin, asha } = setup();

      await expect(
        service.createTeamMember(superadmin, "leadadmin", { name: "Dup", email: asha.email, password: "secret1" }),
      ).rejects.toMatchObject({ response: { fields: { email: expect.any(String) } } });
    });

    it("will not touch a lead admin through the agent routes", async () => {
      const { service, leadAdmin } = setup();
      const other = await service.createTeamMember(leadAdmin, "agent", { name: "X", email: "x@example.com", password: "secret1" });

      await expect(service.resetTeamPassword(leadAdmin, "agent", leadAdmin.id, "another1")).rejects.toMatchObject({ status: 404 });
      await expect(service.resetTeamPassword(leadAdmin, "agent", other.id, "another1")).resolves.toBeUndefined();
    });
  });

  describe("dashboard", () => {
    it("scopes an agent to their own numbers and gives them no team table", async () => {
      const { service, asha, ravi } = setup();
      await service.create(asha, newLead({ restaurantName: "Asha Cafe", status: "interested" }));
      await service.create(ravi, newLead({ restaurantName: "Ravi Dhaba" }));

      const stats = await service.stats(asha, { range: "7", agentId: ravi.id });

      expect(stats.totals).toMatchObject({ leadsAdded: 1, conversations: 1, interested: 1 });
      expect(stats.agents).toBeNull();
    });

    it("lists every active agent for a lead admin, quiet ones as zero", async () => {
      const { service, leadAdmin, asha, ravi, users } = setup();
      await users.setTrustLevel(ravi.id, "restricted");
      await service.create(asha, newLead({ restaurantName: "Asha Cafe" }));

      const stats = await service.stats(leadAdmin, { range: "30" });
      const names = stats.agents?.map((row) => row.name);

      expect(stats.totals.leadsAdded).toBe(1);
      expect(names?.[0]).toBe("Asha");
      expect(names).toContain("Idle Agent");
      expect(names).not.toContain("Ravi");
    });
  });
});
