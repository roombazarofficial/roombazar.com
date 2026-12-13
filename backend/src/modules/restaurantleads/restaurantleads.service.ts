import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";
import { Forbidden, NotFound, ValidationFailed } from "src/common/errors/domain.errors";
import type { User } from "src/domain/user.entity";
import {
  CLOSED_LEAD_STATUSES,
  CONVERSATION_KINDS,
  RECEIPT_REQUIRED_METHODS,
  RESTAURANT_LEAD_STATUS_LABELS,
  WORK_STATUSES,
  type LeadDocument,
  type LeadTeamRole,
  type RestaurantLead,
  type RestaurantLeadStatus,
} from "src/domain/restaurantlead.entity";
import { planTerms, type LeadPlanTerms, type LeadPlanTier } from "src/domain/leadplan.entity";
import {
  RESTAURANT_LEADS_REPOSITORY,
  emptyStatusCounts,
  type LeadStatsScope,
  type RestaurantLeadPatch,
  type RestaurantLeadsRepository,
} from "src/persistence/ports/restaurantleads.repository";
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from "src/persistence/ports/users.repository";
import {
  AUTH_REPOSITORY,
  type AuthRepository,
} from "src/persistence/ports/auth.repository";
import {
  REPORTS_REPOSITORY,
  type ReportsRepository,
} from "src/persistence/ports/reports.repository";
import { hashPassword } from "src/modules/auth/password";
import {
  readCloudinaryCredentials,
  type CloudinaryCredentials,
} from "src/modules/uploads/cloudinarycredentials";
import { buildStats, resolveRange, type AgentFigures, type PreviousCounts } from "./leadstats";
import { LeadPlansService } from "./leadplans.service";
import type {
  AddActivityDto,
  AddProgressDto,
  CreateLeadDto,
  CreateTeamMemberDto,
  LeadDocumentInput,
  ListLeadsDto,
  StatsQueryDto,
  UpdateLeadDto,
  UpdateTeamMemberDto,
  UploadPurpose,
} from "./dto/restaurantleads.dto";

const MB = 1024 * 1024;

/*
  Where each kind of upload goes and what it may be. The signature pins the
  folder and formats, and saved URLs are checked against the same folder, so a
  photo cannot be passed off as a receipt, and no URL can point anywhere else.
*/
const UPLOADS: Record<
  UploadPurpose,
  { folder: string; formats: string; maxBytes: number; field: string; message: string }
> = {
  photo: {
    folder: "roombazar/leads",
    formats: "jpg,jpeg,png,webp,heic",
    maxBytes: 12 * MB,
    field: "photoUrls",
    message: "Upload photos with the photo button",
  },
  document: {
    folder: "roombazar/lead-documents",
    formats: "pdf,jpg,jpeg,png,webp,heic",
    maxBytes: 10 * MB,
    field: "documents",
    message: "Upload documents with the document button",
  },
  receipt: {
    folder: "roombazar/lead-receipts",
    formats: "pdf,jpg,jpeg,png,webp,heic",
    maxBytes: 10 * MB,
    field: "receiptUrl",
    message: "Upload the receipt with the receipt button",
  },
};

const ROLE_NAME: Record<LeadTeamRole, string> = {
  agent: "field agent",
  leadadmin: "lead admin",
};

/**
 * Restaurant leads and the team that works them.
 *
 * The access rule, in one place: an agent sees and changes only the leads
 * assigned to them; a lead admin (or a super admin) sees and changes all of
 * them. Every read and write goes through `scopeFor` or `accessible`.
 *
 * Accounts: a super admin creates lead admins, a lead admin creates agents.
 * Nobody signs up.
 */
@Injectable()
export class RestaurantLeadsService {
  private readonly cloudinary: CloudinaryCredentials | null;

  constructor(
    @Inject(RESTAURANT_LEADS_REPOSITORY)
    private readonly leads: RestaurantLeadsRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(AUTH_REPOSITORY) private readonly auth: AuthRepository,
    @Inject(REPORTS_REPOSITORY) private readonly reports: ReportsRepository,
    config: ConfigService,
    private readonly plans: LeadPlansService,
  ) {
    this.cloudinary = readCloudinaryCredentials(config);
  }

  // ─── Leads ────────────────────────────────────────────────────────────────

  async list(actor: User, query: ListLeadsDto) {
    const page = await this.leads.list({
      agentId: this.scopeFor(actor, query.agentId),
      status: query.status,
      query: query.query,
      followUpBefore: query.due ? endOfTodayIst() : undefined,
      page: query.page,
      pageSize: query.pageSize,
    });

    const people = await this.users.findManyByIds([
      ...new Set(page.items.map((lead) => lead.agentId)),
    ]);

    return {
      ...page,
      items: page.items.map((lead) => ({
        ...lead,
        agentName: people.get(lead.agentId)?.name ?? "Removed account",
      })),
    };
  }

  async summary(actor: User) {
    const agentId = this.scopeFor(actor);
    const [counts, followUpsDue] = await Promise.all([
      this.leads.countByStatus(agentId),
      this.leads.countFollowUpsDue(endOfTodayIst(), agentId),
    ]);
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

    return { counts, total, followUpsDue };
  }

  /** Everything the dashboard draws, for one range and (for admins) one agent. */
  async stats(actor: User, query: StatsQueryDto) {
    const agentId = this.scopeFor(actor, query.agentId);
    const first = query.range === "all" ? await this.leads.firstLeadAt(agentId) : null;
    const range = resolveRange(query.range, new Date(), first);
    const scope: LeadStatsScope = { agentId, from: range.from, to: range.to };

    const [leadFacts, conversations, workUpdates, wonLeads, previous] = await Promise.all([
      this.leads.leadFacts(scope),
      this.leads.activityFacts(scope, CONVERSATION_KINDS),
      this.leads.activityFacts(scope, ["progress"]),
      this.leads.wonLeadFacts(agentId),
      range.previous
        ? this.previousCounts({ agentId, ...range.previous })
        : Promise.resolve(null),
    ]);

    const stats = buildStats({
      range,
      leads: leadFacts,
      conversations,
      workUpdates,
      wonLeads,
      previous,
    });

    // The team comparison is for whoever runs the team, and only across the team.
    const agents =
      isLeadAdmin(actor) && !agentId ? await this.teamFigures(stats.agents) : null;

    return { ...stats, agents };
  }

  async detail(actor: User, id: string) {
    const lead = await this.accessible(actor, id);
    const activities = await this.leads.listActivities(id);
    const people = await this.users.findManyByIds([
      lead.agentId,
      lead.createdById,
      ...lead.documents.map((document) => document.uploadedById),
      ...activities.map((activity) => activity.agentId),
    ]);
    const nameOf = (userId: string) => people.get(userId)?.name ?? "Removed account";

    return {
      lead: {
        ...lead,
        agentName: nameOf(lead.agentId),
        createdByName: nameOf(lead.createdById),
        documents: lead.documents.map((document) => ({
          ...document,
          uploadedByName: nameOf(document.uploadedById),
        })),
      },
      activities: activities.map((activity) => ({
        ...activity,
        agentName: nameOf(activity.agentId),
      })),
    };
  }

  async create(actor: User, dto: CreateLeadDto): Promise<RestaurantLead> {
    if (dto.contactPhone) await this.rejectDuplicate(dto.contactPhone);

    const agentId =
      isLeadAdmin(actor) && dto.agentId ? await this.assignableId(dto.agentId) : actor.id;
    const closed = CLOSED_LEAD_STATUSES.includes(dto.status);
    const { openedAt = null, closedAt = null } = statusSideEffects(dto.status, NEW_LEAD);
    const plan = dto.planTier
      ? planTerms(await this.plans.find(dto.planTier), new Date().toISOString())
      : null;

    const lead = await this.leads.create({
      agentId,
      createdById: actor.id,
      restaurantName: dto.restaurantName,
      ownerName: dto.ownerName ?? null,
      contactPhone: dto.contactPhone ?? null,
      altPhone: dto.altPhone ?? null,
      email: dto.email ?? null,
      restaurantType: dto.restaurantType ?? null,
      cuisine: dto.cuisine ?? null,
      seatingCapacity: dto.seatingCapacity ?? null,
      photoUrls: this.checkUploads(dto.photoUrls ?? [], "photo"),
      documents: this.checkDocuments(actor, dto.documents ?? [], []),
      address: dto.address ?? null,
      area: dto.area ?? null,
      city: dto.city ?? null,
      pincode: dto.pincode ?? null,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      status: dto.status,
      notInterestedReason:
        dto.status === "notinterested" ? (dto.notInterestedReason ?? null) : null,
      nextFollowUpAt: closed ? null : (dto.nextFollowUpAt?.toISOString() ?? null),
      notes: dto.notes ?? null,
      plan,
      openedAt,
      closedAt,
    });

    // A lead recorded with an answer was recorded standing in the restaurant,
    // so it doubles as the first visit in the history.
    if (lead.status !== "pending") {
      await this.leads.addActivity({
        leadId: lead.id,
        agentId: actor.id,
        kind: "visit",
        outcome: lead.status,
        note: dto.notes ?? "Recorded at the first visit.",
        latitude: lead.latitude,
        longitude: lead.longitude,
      });
    }

    return lead;
  }

  async update(actor: User, id: string, dto: UpdateLeadDto): Promise<RestaurantLead> {
    const lead = await this.accessible(actor, id);

    if (dto.contactPhone && dto.contactPhone !== lead.contactPhone) {
      await this.rejectDuplicate(dto.contactPhone, lead.id);
    }

    const { agentId, nextFollowUpAt, photoUrls, documents, planTier, ...fields } = dto;
    const patch: RestaurantLeadPatch = { ...fields };

    if (agentId !== undefined && agentId !== lead.agentId) {
      if (!isLeadAdmin(actor)) throw new Forbidden("Only a lead admin can reassign a lead.");
      patch.agentId = await this.assignableId(agentId);
    }

    if (photoUrls !== undefined) patch.photoUrls = this.checkUploads(photoUrls, "photo");
    if (documents !== undefined) {
      patch.documents = this.checkDocuments(actor, documents, lead.documents);
    }
    if (nextFollowUpAt !== undefined) {
      patch.nextFollowUpAt = nextFollowUpAt?.toISOString() ?? null;
    }
    const plan = await this.planChange(actor, lead, planTier);
    if (plan !== undefined) patch.plan = plan;

    const previousStatus = lead.status;
    const newStatus = dto.status !== undefined && dto.status !== previousStatus ? dto.status : null;
    if (newStatus) Object.assign(patch, statusSideEffects(newStatus, lead));
    if (dto.status !== undefined && dto.status !== "notinterested") {
      patch.notInterestedReason = null;
    }

    const updated = await this.leads.update(id, patch);

    // A status changed on the edit form still belongs in the history.
    if (newStatus) {
      await this.leads.addActivity({
        leadId: id,
        agentId: actor.id,
        kind: "note",
        outcome: newStatus,
        note: `Status changed from ${RESTAURANT_LEAD_STATUS_LABELS[previousStatus]} to ${RESTAURANT_LEAD_STATUS_LABELS[newStatus]}.`,
        latitude: null,
        longitude: null,
      });
    }
    // So is the plan: it sets the price and the agent's commission.
    if (plan !== undefined) {
      await this.leads.addActivity({
        leadId: id,
        agentId: actor.id,
        kind: "note",
        outcome: updated.status,
        note: planNote(lead.plan, plan),
        latitude: null,
        longitude: null,
      });
    }

    return updated;
  }

  async remove(actor: User, id: string): Promise<void> {
    if (!isLeadAdmin(actor)) throw new Forbidden("Only a lead admin can delete a lead.");
    await this.accessible(actor, id);
    await this.leads.delete(id);
  }

  /**
   * Records a visit, call or note, and moves the lead to the outcome.
   *
   * This is the agent's main action: back from a restaurant, they log what the
   * owner said and whether they are interested.
   */
  async addActivity(actor: User, id: string, dto: AddActivityDto) {
    const lead = await this.accessible(actor, id);

    const activity = await this.leads.addActivity({
      leadId: id,
      agentId: actor.id,
      kind: dto.kind,
      outcome: dto.outcome,
      note: dto.note,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
    });

    const patch: RestaurantLeadPatch = {
      status: dto.outcome,
      ...statusSideEffects(dto.outcome, lead),
      notInterestedReason:
        dto.outcome === "notinterested"
          ? (dto.notInterestedReason ?? lead.notInterestedReason)
          : null,
    };
    if (dto.nextFollowUpAt !== undefined && !CLOSED_LEAD_STATUSES.includes(dto.outcome)) {
      patch.nextFollowUpAt = dto.nextFollowUpAt?.toISOString() ?? null;
    }
    // The first time a visit is geotagged, the lead learns where it is.
    if (lead.latitude === null && dto.latitude != null && dto.longitude != null) {
      patch.latitude = dto.latitude;
      patch.longitude = dto.longitude;
    }

    const updated = await this.leads.update(id, patch);
    return { lead: updated, activity };
  }

  /**
   * A work update on an open lead: how far the work is, and any deposit taken.
   *
   * A deposit needs its payment method, and a card or UPI payment its receipt;
   * cash may come with one. At 100% the update can close the lead.
   */
  async addProgress(actor: User, id: string, dto: AddProgressDto) {
    const lead = await this.accessible(actor, id);

    if (lead.status !== "open") {
      throw new ValidationFailed(
        "Work updates are for open leads. Set the status to Open when the work starts.",
      );
    }

    const amount = dto.depositAmount ?? null;
    const method = amount ? (dto.paymentMethod ?? null) : null;
    if (amount && !method) {
      throw new ValidationFailed("Pick how the deposit was paid", {
        paymentMethod: "Pick cash, card or UPI",
      });
    }

    const receiptUrl =
      amount && dto.receiptUrl ? (this.checkUploads([dto.receiptUrl], "receipt")[0] ?? null) : null;
    if (method && RECEIPT_REQUIRED_METHODS.includes(method) && !receiptUrl) {
      const message = `Upload the ${method === "upi" ? "UPI" : "card"} receipt`;
      throw new ValidationFailed(message, { receiptUrl: message });
    }

    if (dto.close && dto.progress < 100) {
      throw new ValidationFailed("Close the lead when the work is 100% done", {
        progress: "Set the work to 100% to close the lead",
      });
    }

    const outcome: RestaurantLeadStatus = dto.close ? "closed" : "open";
    return this.leads.recordProgress({
      activity: {
        leadId: id,
        agentId: actor.id,
        kind: "progress",
        outcome,
        note: dto.note ?? "",
        latitude: null,
        longitude: null,
        progress: dto.progress,
        depositAmount: amount,
        paymentMethod: method,
        receiptUrl,
      },
      patch: {
        workProgress: dto.progress,
        ...(dto.close && { status: outcome, ...statusSideEffects(outcome, lead) }),
      },
      depositIncrement: amount ?? 0,
    });
  }

  /**
   * A signed direct upload to Cloudinary: a lead photo, a document or a receipt.
   *
   * Same arrangement as listing photos (see UploadsController): the file goes
   * from the phone straight to Cloudinary, and the signature pins the folder
   * and formats so a client cannot widen them.
   */
  uploadSignature(actor: User, purpose: UploadPurpose) {
    if (!this.cloudinary) {
      throw new ValidationFailed(
        "Uploads are not set up. Add the Cloudinary keys to backend/.env and restart the backend.",
      );
    }

    const upload = UPLOADS[purpose];
    const { cloudName, apiKey, apiSecret } = this.cloudinary;
    const timestamp = Math.round(Date.now() / 1000);
    const folder = `${upload.folder}/${actor.id}`;
    // assetId, not publicId: the serializer would unwrap a "public" prefix.
    const assetId = randomUUID();

    const signature = cloudinary.utils.api_sign_request(
      {
        folder,
        public_id: assetId,
        timestamp,
        allowed_formats: upload.formats,
        invalidate: "true",
      },
      apiSecret,
    );

    return {
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      assetId,
      allowedFormats: upload.formats.split(","),
      maxBytes: upload.maxBytes,
      // image/upload takes PDFs too, and keeps them previewable.
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    };
  }

  // ─── Team accounts ────────────────────────────────────────────────────────
  //
  // Lead admins manage agents; super admins manage lead admins. The controllers
  // enforce who may call which role.

  async listTeam(role: LeadTeamRole) {
    const [members, counts] = await Promise.all([
      this.users.findByRole(role),
      this.leads.countByAgent(),
    ]);

    return members
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((member) => presentMember(member, counts.get(member.id)));
  }

  async createTeamMember(actor: User, role: LeadTeamRole, dto: CreateTeamMemberDto) {
    if (await this.users.findByEmail(dto.email)) {
      throw new ValidationFailed("That email already has an account", {
        email: "That email already has an account",
      });
    }

    const now = new Date().toISOString();
    const member = await this.users.create({
      id: randomUUID(),
      email: dto.email,
      // Whoever creates the account vouches for the address; there is no sign-up.
      emailVerifiedAt: now,
      passwordHash: await hashPassword(dto.password),
      phone: dto.phone ?? null,
      phoneVerifiedAt: null,
      name: dto.name,
      avatarUrl: null,
      role,
      trustLevel: "verified",
      verifications: ["email"],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    await this.audit(actor, "changerole", member.id, `Created ${ROLE_NAME[role]} account`);
    return presentMember(member);
  }

  async updateTeamMember(
    actor: User,
    role: LeadTeamRole,
    id: string,
    dto: UpdateTeamMemberDto,
  ) {
    const member = await this.memberById(role, id);

    let updated = member;
    if (dto.name !== undefined || dto.phone !== undefined) {
      updated = await this.users.update(id, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
      });
      await this.audit(actor, "updateuser", id, `Edited ${ROLE_NAME[role]} details`);
    }

    if (dto.active !== undefined && dto.active !== (member.trustLevel !== "restricted")) {
      // Login already refuses restricted accounts; revoking the sessions signs
      // them out of the app they have open right now.
      updated = await this.users.setTrustLevel(id, dto.active ? "verified" : "restricted");
      if (!dto.active) await this.auth.revokeAllForUser(id);
      await this.audit(
        actor,
        dto.active ? "unrestrictuser" : "restrictuser",
        id,
        `${capitalise(ROLE_NAME[role])} ${dto.active ? "reactivated" : "deactivated"}`,
      );
    }

    const counts = await this.leads.countByAgent();
    return presentMember(updated, counts.get(id));
  }

  async resetTeamPassword(
    actor: User,
    role: LeadTeamRole,
    id: string,
    password: string,
  ): Promise<void> {
    await this.memberById(role, id);
    await this.users.update(id, { passwordHash: await hashPassword(password) });
    await this.auth.revokeAllForUser(id);
    await this.audit(actor, "updateuser", id, `Reset ${ROLE_NAME[role]} password`);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  /** The assignee filter a query must use. An agent can never widen it. */
  private scopeFor(actor: User, requested?: string): string | undefined {
    if (isLeadAdmin(actor)) return requested || undefined;
    return actor.id;
  }

  private async accessible(actor: User, id: string): Promise<RestaurantLead> {
    const lead = await this.leads.findById(id);
    // Someone else's lead reads as missing, not forbidden, so ids cannot be probed.
    if (!lead || (!isLeadAdmin(actor) && lead.agentId !== actor.id)) {
      throw new NotFound("Lead");
    }
    return lead;
  }

  private async rejectDuplicate(contactPhone: string, exceptId?: string): Promise<void> {
    const existing = await this.leads.findByContactPhone(contactPhone);
    if (!existing || existing.id === exceptId) return;

    const owner = await this.users.findById(existing.agentId);
    const message = `This number is already saved as "${existing.restaurantName}" (${owner?.name ?? "another agent"}).`;
    throw new ValidationFailed(message, { contactPhone: message });
  }

  private async memberById(role: LeadTeamRole, id: string): Promise<User> {
    const user = await this.users.findById(id);
    if (!user || user.deletedAt || user.role !== role) {
      throw new NotFound(role === "agent" ? "Agent" : "Lead admin");
    }
    return user;
  }

  /** A lead can be assigned to an active agent, or kept by whoever runs the team. */
  private async assignableId(id: string): Promise<string> {
    const user = await this.users.findById(id);
    const assignable =
      user &&
      !user.deletedAt &&
      (user.role === "agent" || isLeadAdmin(user)) &&
      user.trustLevel !== "restricted";

    if (!assignable) {
      throw new ValidationFailed("Pick an active agent", { agentId: "Pick an active agent" });
    }
    return user.id;
  }

  /** Uploads must be our own: right cloud, and the folder for their purpose. */
  private checkUploads(urls: string[], purpose: UploadPurpose): string[] {
    const unique = [...new Set(urls)];
    if (unique.length === 0) return unique;

    const upload = UPLOADS[purpose];
    const prefix = this.cloudinary
      ? `https://res.cloudinary.com/${this.cloudinary.cloudName}/image/upload/`
      : null;
    // Folder names are plain [a-z/-], so they need no escaping in a pattern.
    const path = new RegExp(`/${upload.folder}/[A-Za-z0-9]+/[A-Za-z0-9-]+\\.[A-Za-z0-9]+$`);
    const fromUploader = (url: string) =>
      prefix !== null && url.startsWith(prefix) && path.test(url);

    if (!unique.every(fromUploader)) {
      throw new ValidationFailed(upload.message, { [upload.field]: upload.message });
    }
    return unique;
  }

  /**
   * The lead's documents as saved: our own uploads, one entry per file. A
   * document already on the lead keeps who uploaded it and when.
   */
  private checkDocuments(
    actor: User,
    incoming: LeadDocumentInput[],
    existing: LeadDocument[],
  ): LeadDocument[] {
    this.checkUploads(
      incoming.map((document) => document.url),
      "document",
    );

    const before = new Map(existing.map((document) => [document.url, document]));
    const now = new Date().toISOString();
    const seen = new Set<string>();
    const documents: LeadDocument[] = [];

    for (const document of incoming) {
      if (seen.has(document.url)) continue;
      seen.add(document.url);
      const known = before.get(document.url);
      documents.push({
        kind: document.kind,
        url: document.url,
        name: document.name,
        uploadedById: known?.uploadedById ?? actor.id,
        uploadedAt: known?.uploadedAt ?? now,
      });
    }
    return documents;
  }

  /**
   * The plan to store, or undefined to leave it alone.
   *
   * Picking the plan a lead already has keeps the terms it was sold on, even
   * if the plan has been edited since. Once the work has started the plan is
   * the deal itself, price and commission, so only a lead admin may change it.
   */
  private async planChange(
    actor: User,
    lead: RestaurantLead,
    tier: LeadPlanTier | null | undefined,
  ): Promise<LeadPlanTerms | null | undefined> {
    if (tier === undefined || tier === (lead.plan?.tier ?? null)) return undefined;
    if (lead.plan && WORK_STATUSES.includes(lead.status) && !isLeadAdmin(actor)) {
      throw new Forbidden("The plan is fixed once the work starts. Ask a lead admin to change it.");
    }
    return tier ? planTerms(await this.plans.find(tier), new Date().toISOString()) : null;
  }

  private async previousCounts(scope: LeadStatsScope): Promise<PreviousCounts> {
    const [leadsAdded, conversations, started, deposits] = await Promise.all([
      this.leads.countLeads(scope),
      this.leads.countActivities(scope, CONVERSATION_KINDS),
      this.leads.countLeads(scope, WORK_STATUSES),
      this.leads.sumDeposits(scope),
    ]);
    return { leadsAdded, conversations, started, deposits };
  }

  /** One row per assignee; every active agent appears, so a quiet one shows as zero. */
  private async teamFigures(figures: AgentFigures[]) {
    const rows = new Map(figures.map((row) => [row.agentId, row]));
    for (const agent of await this.users.findByRole("agent")) {
      if (agent.trustLevel !== "restricted" && !rows.has(agent.id)) {
        rows.set(agent.id, {
          agentId: agent.id,
          leadsAdded: 0,
          conversations: 0,
          interested: 0,
          started: 0,
          deposits: 0,
          commission: 0,
          commissionPending: 0,
        });
      }
    }

    const people = await this.users.findManyByIds([...rows.keys()]);

    return [...rows.values()]
      .map((row) => {
        const person = people.get(row.agentId);
        return {
          id: row.agentId,
          name: person?.name ?? "Removed account",
          role: person?.role ?? null,
          active: Boolean(person && !person.deletedAt && person.trustLevel !== "restricted"),
          leadsAdded: row.leadsAdded,
          conversations: row.conversations,
          interested: row.interested,
          started: row.started,
          deposits: row.deposits,
          commission: row.commission,
          commissionPending: row.commissionPending,
        };
      })
      .sort(
        (a, b) =>
          b.leadsAdded - a.leadsAdded ||
          b.conversations - a.conversations ||
          a.name.localeCompare(b.name),
      );
  }

  private async audit(actor: User, action: string, targetId: string, note: string) {
    await this.reports.recordAction({
      id: randomUUID(),
      moderatorId: actor.id,
      targetType: "user",
      targetId,
      action: action as never,
      note,
      createdAt: new Date().toISOString(),
    });
  }
}

export function isLeadAdmin(user: Pick<User, "role">): boolean {
  return user.role === "leadadmin" || user.role === "superadmin";
}

/** A lead about to be created, for statusSideEffects. */
const NEW_LEAD = { status: "pending", openedAt: null, closedAt: null } as const;

/**
 * What moving to a status does besides setting it: the work dates, and no
 * follow-up date once there is nothing left to follow up. Timestamps already
 * set are kept, so a lead reopened later still shows when the work began.
 */
function statusSideEffects(
  status: RestaurantLeadStatus,
  lead: Pick<RestaurantLead, "status" | "openedAt" | "closedAt">,
): RestaurantLeadPatch {
  const now = new Date().toISOString();
  if (status === "open") return { openedAt: lead.openedAt ?? now, closedAt: null };
  if (status === "closed") {
    return {
      openedAt: lead.openedAt ?? now,
      closedAt: lead.status === "closed" ? (lead.closedAt ?? now) : now,
      nextFollowUpAt: null,
    };
  }
  if (status === "notinterested") return { openedAt: null, closedAt: null, nextFollowUpAt: null };
  return { openedAt: null, closedAt: null };
}

/** The last instant of today in India, where the follow-up dates live. */
function endOfTodayIst(): Date {
  const istOffset = 330 * 60_000;
  const istNow = new Date(Date.now() + istOffset);
  const endIst = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    23,
    59,
    59,
    999,
  );
  return new Date(endIst - istOffset);
}

const RUPEES = new Intl.NumberFormat("en-IN");

/** The history line for a plan chosen, changed or cleared. */
function planNote(before: LeadPlanTerms | null, after: LeadPlanTerms | null): string {
  if (!after) return `Plan removed (was ${before?.name ?? "none"}).`;
  const terms = `${after.name}, ₹${RUPEES.format(after.price)}`;
  return before ? `Plan changed from ${before.name} to ${terms}.` : `Plan set to ${terms}.`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function presentMember(member: User, counts = emptyStatusCounts()) {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    // `phone` is stripped by the serializer; the public prefix opts it back in.
    publicPhone: member.phone,
    role: member.role,
    active: member.trustLevel !== "restricted",
    createdAt: member.createdAt,
    counts,
    total: Object.values(counts).reduce((sum, n) => sum + n, 0),
  };
}
