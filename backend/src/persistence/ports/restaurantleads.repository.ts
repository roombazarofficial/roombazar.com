import type {
  ActivityFact,
  LeadFact,
  LeadPaymentMethod,
  RestaurantLead,
  RestaurantLeadActivity,
  RestaurantLeadActivityKind,
  RestaurantLeadStatus,
  WonLeadFact,
} from "src/domain/restaurantlead.entity";

export const RESTAURANT_LEADS_REPOSITORY = Symbol("RESTAURANT_LEADS_REPOSITORY");

export type CreateRestaurantLeadInput = Omit<
  RestaurantLead,
  "id" | "lastActivityAt" | "workProgress" | "depositTotal" | "createdAt" | "updatedAt"
>;

/** depositTotal is not here: it only moves through recordProgress, atomically. */
export type RestaurantLeadPatch = Partial<
  Omit<RestaurantLead, "id" | "createdById" | "depositTotal" | "createdAt" | "updatedAt">
>;

export interface RestaurantLeadCriteria {
  /** Only this agent's leads. Always set for an agent. */
  agentId?: string;
  status?: RestaurantLeadStatus;
  /** Matches restaurant name, owner, phone, area or city. */
  query?: string;
  /** Only leads whose follow-up date is on or before this time. */
  followUpBefore?: Date;
  page: number;
  pageSize: number;
}

export interface RestaurantLeadPage {
  items: RestaurantLead[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface AddRestaurantLeadActivityInput {
  leadId: string;
  agentId: string;
  kind: RestaurantLeadActivityKind;
  outcome: RestaurantLeadStatus;
  note: string;
  latitude: number | null;
  longitude: number | null;
  /** Work updates only. */
  progress?: number | null;
  depositAmount?: number | null;
  paymentMethod?: LeadPaymentMethod | null;
  receiptUrl?: string | null;
}

export interface RecordProgressInput {
  /** The work update itself, kind "progress". */
  activity: AddRestaurantLeadActivityInput;
  /** Applied to the lead with it: the new progress, and a status if the work finished. */
  patch: RestaurantLeadPatch;
  /** Added to the lead's deposit total in the same write, so concurrent updates both count. */
  depositIncrement: number;
}

/** A time window for dashboard counts, optionally one agent's. */
export interface LeadStatsScope {
  agentId?: string;
  /** Inclusive. */
  from: Date;
  /** Exclusive. */
  to: Date;
}

export type StatusCounts = Record<RestaurantLeadStatus, number>;

export interface RestaurantLeadsRepository {
  create(input: CreateRestaurantLeadInput): Promise<RestaurantLead>;
  findById(id: string): Promise<RestaurantLead | null>;
  /** For duplicate detection: two agents should not pitch the same owner. */
  findByContactPhone(phone: string): Promise<RestaurantLead | null>;
  list(criteria: RestaurantLeadCriteria): Promise<RestaurantLeadPage>;
  update(id: string, patch: RestaurantLeadPatch): Promise<RestaurantLead>;
  delete(id: string): Promise<void>;

  countByStatus(agentId?: string): Promise<StatusCounts>;
  countFollowUpsDue(before: Date, agentId?: string): Promise<number>;
  /** All-time status counts per assignee, for the team tables. */
  countByAgent(): Promise<Map<string, StatusCounts>>;

  /** Appends an activity and bumps the lead's lastActivityAt. */
  addActivity(input: AddRestaurantLeadActivityInput): Promise<RestaurantLeadActivity>;
  /** Appends a work update and applies it to the lead, in one transaction. */
  recordProgress(
    input: RecordProgressInput,
  ): Promise<{ lead: RestaurantLead; activity: RestaurantLeadActivity }>;
  listActivities(leadId: string): Promise<RestaurantLeadActivity[]>;

  // ─── Dashboard ────────────────────────────────────────────────────────────
  /** Leads created in the window. */
  leadFacts(scope: LeadStatsScope): Promise<LeadFact[]>;
  /** Activities of these kinds logged in the window. */
  activityFacts(
    scope: LeadStatsScope,
    kinds: RestaurantLeadActivityKind[],
  ): Promise<ActivityFact[]>;
  /** Leads created in the window, optionally only those now in these statuses. */
  countLeads(scope: LeadStatsScope, statuses?: RestaurantLeadStatus[]): Promise<number>;
  countActivities(
    scope: LeadStatsScope,
    kinds: RestaurantLeadActivityKind[],
  ): Promise<number>;
  /** Rupees taken in work updates logged in the window. */
  sumDeposits(scope: LeadStatsScope): Promise<number>;
  /** When the first lead in scope was created; null when there are none. */
  firstLeadAt(agentId?: string): Promise<Date | null>;
  /**
   * Every lead now open or closed, optionally one agent's: plan sales and
   * commission are worked out from these. Small: only won deals.
   */
  wonLeadFacts(agentId?: string): Promise<WonLeadFact[]>;
}

export function emptyStatusCounts(): StatusCounts {
  return { pending: 0, interested: 0, notinterested: 0, open: 0, closed: 0 };
}
