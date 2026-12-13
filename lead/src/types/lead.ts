/*
  Where a lead stands. Pending until the owner decides; interested or not
  interested after a visit; open once the deal is agreed and the work has
  started; closed when the work is finished.
*/
export type LeadStatus = "pending" | "interested" | "notinterested" | "open" | "closed";

export type RestaurantType =
  | "dinein"
  | "cafe"
  | "quickservice"
  | "cloudkitchen"
  | "bakery"
  | "dhaba"
  | "bar"
  | "sweetshop"
  | "other";

/** "progress" is a work update, saved from the Process form. */
export type ActivityKind = "visit" | "call" | "note" | "progress";

/** What an agent logs by hand on the lead page. */
export type LoggedActivityKind = Exclude<ActivityKind, "progress">;

export type PaymentMethod = "cash" | "card" | "upi";

export type DocumentKind =
  | "fssai"
  | "gst"
  | "tradelicence"
  | "menu"
  | "agreement"
  | "idproof"
  | "bankdetails"
  | "other";

export const MAX_LEAD_PHOTOS = 8;
export const MAX_LEAD_DOCUMENTS = 20;

/** A document as the lead form holds and sends it. */
export interface DocumentDraft {
  kind: DocumentKind;
  url: string;
  name: string;
}

/** A document saved on a lead. */
export interface LeadDocument extends DocumentDraft {
  uploadedById: string;
  uploadedAt: string;
  /** On the lead page only. */
  uploadedByName?: string;
}

export interface Lead {
  id: string;
  agentId: string;
  agentName: string;
  createdById: string;
  createdByName?: string;
  /** The only field that is always present. */
  restaurantName: string;
  ownerName: string | null;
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
  status: LeadStatus;
  notInterestedReason: string | null;
  nextFollowUpAt: string | null;
  notes: string | null;
  /** Percent of the work done, 0-100, from the latest work update. */
  workProgress: number;
  /** Deposits taken so far, in whole rupees. */
  depositTotal: number;
  lastActivityAt: string;
  /** When the work started and when it finished. */
  openedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  leadId: string;
  agentId: string;
  agentName: string;
  kind: ActivityKind;
  outcome: LeadStatus;
  note: string;
  latitude: number | null;
  longitude: number | null;
  /** Work updates only. */
  progress: number | null;
  /** Whole rupees; work updates only. */
  depositAmount: number | null;
  paymentMethod: PaymentMethod | null;
  receiptUrl: string | null;
  createdAt: string;
}

export interface LeadPage {
  items: Lead[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export type StatusCounts = Record<LeadStatus, number>;

/** A field agent (or, in the console, a lead admin) account. */
export interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  active: boolean;
  createdAt: string;
  counts: StatusCounts;
  total: number;
}

export const RANGE_KEYS = ["7", "30", "90", "all"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];
export type Granularity = "day" | "week" | "month";

export interface AgentFigures {
  id: string;
  name: string;
  role: Role | null;
  active: boolean;
  leadsAdded: number;
  conversations: number;
  interested: number;
  /** Their leads added in the range that are now open or closed. */
  started: number;
  /** Rupees taken in their work updates. */
  deposits: number;
}

/** GET /restaurant-leads/stats. Every figure is one slice of the same range. */
export interface LeadStats {
  range: { key: RangeKey; granularity: Granularity; firstDay: string; lastDay: string };
  totals: { leadsAdded: number; conversations: number; interested: number; started: number; deposits: number };
  previous: { leadsAdded: number; conversations: number; started: number; deposits: number } | null;
  statuses: StatusCounts;
  outcomes: StatusCounts;
  series: { key: string; leadsAdded: number; conversations: number }[];
  /** Lead admins only, across the whole team. */
  agents: AgentFigures[] | null;
}

/** What a signed upload is for; each has its own Cloudinary folder and formats. */
export type UploadPurpose = "photo" | "document" | "receipt";

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  assetId: string;
  allowedFormats: string[];
  maxBytes: number;
  uploadUrl: string;
}

export type Role = "user" | "moderator" | "admin" | "superadmin" | "agent" | "leadadmin";

export interface SignedInUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** Who may use this app at all. */
export const LEAD_TEAM_ROLES: Role[] = ["agent", "leadadmin", "superadmin"];

/** Lead admins run the team; super admins oversee everything. */
export function isLeadAdmin(user: Pick<SignedInUser, "role">): boolean {
  return user.role === "leadadmin" || user.role === "superadmin";
}

export function roleLabel(role: Role): string {
  if (role === "agent") return "Field agent";
  if (role === "leadadmin") return "Lead admin";
  if (role === "superadmin") return "Super admin";
  return role;
}
