import type { LeadPlanTerms } from "./leadplan.entity";

/*
  Where a lead stands. Pending until the owner decides; interested or not
  interested after a visit; open once the deal is agreed and the work has
  started; closed when the work is finished.
*/
export const RESTAURANT_LEAD_STATUSES = [
  "pending",
  "interested",
  "notinterested",
  "open",
  "closed",
] as const;
export type RestaurantLeadStatus = (typeof RESTAURANT_LEAD_STATUSES)[number];

export const RESTAURANT_LEAD_STATUS_LABELS: Record<RestaurantLeadStatus, string> = {
  pending: "Pending",
  interested: "Interested",
  notinterested: "Not interested",
  open: "Open",
  closed: "Closed",
};

/** Statuses after which there is nothing left to follow up. */
export const CLOSED_LEAD_STATUSES: readonly RestaurantLeadStatus[] = [
  "notinterested",
  "closed",
];

/** The deal was won: the work has started, or is finished. */
export const WORK_STATUSES: RestaurantLeadStatus[] = ["open", "closed"];

export const RESTAURANT_TYPES = [
  "dinein",
  "cafe",
  "quickservice",
  "cloudkitchen",
  "bakery",
  "dhaba",
  "bar",
  "sweetshop",
  "other",
] as const;
export type RestaurantType = (typeof RESTAURANT_TYPES)[number];

export const RESTAURANT_LEAD_ACTIVITY_KINDS = ["visit", "call", "note", "progress"] as const;
export type RestaurantLeadActivityKind =
  (typeof RESTAURANT_LEAD_ACTIVITY_KINDS)[number];

/** What an agent logs by hand. Work updates have their own form and endpoint. */
export const LOGGED_ACTIVITY_KINDS = ["visit", "call", "note"] as const;

/** Activities that are a conversation with the owner, as opposed to a note. */
export const CONVERSATION_KINDS: RestaurantLeadActivityKind[] = ["visit", "call"];

export const LEAD_PAYMENT_METHODS = ["cash", "card", "upi"] as const;
export type LeadPaymentMethod = (typeof LEAD_PAYMENT_METHODS)[number];

/** A card slip or a UPI screenshot always exists, so it is always asked for. */
export const RECEIPT_REQUIRED_METHODS: readonly LeadPaymentMethod[] = ["card", "upi"];

export const LEAD_DOCUMENT_KINDS = [
  "fssai",
  "gst",
  "tradelicence",
  "menu",
  "agreement",
  "idproof",
  "bankdetails",
  "other",
] as const;
export type LeadDocumentKind = (typeof LEAD_DOCUMENT_KINDS)[number];

/** The two roles that work leads, besides super admins. */
export type LeadTeamRole = "agent" | "leadadmin";

export const MAX_LEAD_PHOTOS = 8;
export const MAX_LEAD_DOCUMENTS = 20;

export interface LeadDocument {
  kind: LeadDocumentKind;
  /** Cloudinary URL under roombazar/lead-documents/. */
  url: string;
  name: string;
  uploadedById: string;
  uploadedAt: string;
}

export interface RestaurantLead {
  id: string;
  /** Who the lead is assigned to: an agent, or the admin who keeps it. */
  agentId: string;
  createdById: string;

  /** The only required detail; everything else is filled in as it is learned. */
  restaurantName: string;
  ownerName: string | null;
  /** Not `phone`: the serializer drops that key from every response. */
  contactPhone: string | null;
  altPhone: string | null;
  email: string | null;
  restaurantType: RestaurantType | null;
  cuisine: string | null;
  seatingCapacity: number | null;
  photoUrls: string[];
  documents: LeadDocument[];

  address: string | null;
  area: string | null;
  city: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;

  status: RestaurantLeadStatus;
  notInterestedReason: string | null;
  nextFollowUpAt: string | null;
  notes: string | null;

  /** Percent of the work done, 0-100, from the latest work update. */
  workProgress: number;
  /** Deposits taken so far, in whole rupees. */
  depositTotal: number;
  /** The website plan the owner took, on the terms it had then. */
  plan: LeadPlanTerms | null;

  lastActivityAt: string;
  /** When the work started and when it finished. */
  openedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantLeadActivity {
  id: string;
  leadId: string;
  agentId: string;
  kind: RestaurantLeadActivityKind;
  outcome: RestaurantLeadStatus;
  note: string;
  latitude: number | null;
  longitude: number | null;
  /** Work updates only. */
  progress: number | null;
  /** Whole rupees; work updates only. */
  depositAmount: number | null;
  paymentMethod: LeadPaymentMethod | null;
  receiptUrl: string | null;
  createdAt: string;
}

/** The slice of a lead the dashboard counts. */
export interface LeadFact {
  agentId: string;
  status: RestaurantLeadStatus;
  createdAt: Date;
}

/** A lead whose work has started (open) or finished (closed), for plan sales and commission. */
export interface WonLeadFact {
  agentId: string;
  status: RestaurantLeadStatus;
  plan: LeadPlanTerms | null;
  openedAt: Date | null;
  closedAt: Date | null;
}

/** The slice of an activity the dashboard counts. */
export interface ActivityFact {
  agentId: string;
  kind: RestaurantLeadActivityKind;
  outcome: RestaurantLeadStatus;
  depositAmount: number | null;
  createdAt: Date;
}
