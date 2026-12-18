import type { Listing, ListingStatus } from "@/types/listing";
import type { Report } from "@/types/report";

const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${base}/api/superadmin${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { code?: string; message?: string; fields?: Record<string, string> }
      | null;

    const fieldDetail = body?.fields
      ? " — " +
        Object.entries(body.fields)
          .map(([k, v]) => `${k}: ${v}`)
          .join("; ")
      : "";

    throw new SuperAdminError(
      (body?.message ?? `Request failed (${response.status})`) + fieldDetail,
      response.status,
      body?.code,
    );
  }

  if (response.status === 204) return undefined as T;

  return (await response.json()) as T;
}

export class SuperAdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "SuperAdminError";
  }
}


export interface DashboardSummary {
  needsAction: {
    pendingApproval: number;
    openReports: number;
    oldestPendingHours: number;
  };
  listings: Record<ListingStatus, number>;
  staff: { superAdmins: number; admins: number; moderators: number };
}

export const getDashboard = () => request<DashboardSummary>("/dashboard");


export interface ApprovalRow {
  listing: Listing;
  ownerId: string;
  ownerName: string;
  ownerTrustLevel: string;
  ownerJoinedAt: string;
  flags: string[];
  waitingHours: number;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export const getApprovalQueue = (page = 1) =>
  request<Paged<ApprovalRow>>(`/approvals?page=${page}`);

export const getApproval = (id: string) =>
  request<ApprovalRow>(`/approvals/${id}`);

export const approveListing = (id: string, note = "") =>
  request<Listing>(`/approvals/${id}/approve`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const rejectListing = (id: string, reason: string) =>
  request<Listing>(`/approvals/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const suspendListing = (id: string, reason: string) =>
  request<Listing>(`/approvals/${id}/suspend`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const reinstateListing = (id: string, note = "") =>
  request<Listing>(`/approvals/${id}/reinstate`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const approveMany = (listingIds: string[]) =>
  request<{
    approved: number;
    failed: number;
    outcomes: { listingId: string; ok: boolean; error?: string }[];
  }>("/approvals/bulk-approve", {
    method: "POST",
    body: JSON.stringify({ listingIds }),
  });


export interface AdminListingRow {
  listing: Listing;
  ownerId: string;
  ownerName: string;
}

export const getListings = (params: Record<string, string | number> = {}) => {
  const query = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  );

  return request<Paged<AdminListingRow>>(`/listings?${query}`);
};

export const getListingCounts = () =>
  request<Record<string, number>>("/listings/counts");

export interface AdminListingDetail {
  listing: Listing & { cityId: string; localityId: string };
  owner: {
    id: string;
    name: string;
    // The API serializer renames `publicEmail` → `email` and `publicPhone` → `phone`.
    email: string;
    phone: string | null;
    trustLevel: string;
    joinedAt: string;
  } | null;
  reportCount: number;
}

export const getListing = (id: string) =>
  request<AdminListingDetail>(`/listings/${id}`);

export const editListing = (
  id: string,
  patch: Record<string, unknown> & { reason: string },
) =>
  request<Listing>(`/listings/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deleteListing = (id: string) =>
  request<void>(`/listings/${id}`, { method: "DELETE" });


export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  /** agent and leadadmin are the restaurant lead team, managed from their own pages. */
  role: "user" | "moderator" | "admin" | "superadmin" | "agent" | "leadadmin";
  trustLevel: "new" | "verified" | "trusted" | "restricted";
  /** Approved verifications: any of phone, email, governmentid, ownership. */
  verifications?: VerificationKind[];
  createdAt: string;
  deletedAt: string | null;
}

export const getUsers = (params: Record<string, string | number> = {}) => {
  const query = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  );

  return request<Paged<AdminUser>>(`/users?${query}`);
};

export interface AdminUserDetail {
  user: AdminUser;
  // The API serializer renames `publicEmail` → `email` and `publicPhone` → `phone`.
  email: string;
  phone: string | null;
  limits: Record<string, number | boolean>;
  listingCounts: Record<string, number>;
  reportCount: number;
}

export const getUser = (id: string) =>
  request<AdminUserDetail>(`/users/${id}`);

export const setUserRole = (id: string, role: string, reason: string) =>
  request<AdminUser>(`/users/${id}/role`, {
    method: "POST",
    body: JSON.stringify({ role, reason }),
  });

export const setUserTrustLevel = (
  id: string,
  trustLevel: string,
  reason: string,
) =>
  request<AdminUser>(`/users/${id}/trustlevel`, {
    method: "POST",
    body: JSON.stringify({ trustLevel, reason }),
  });

export const deleteUser = (id: string) =>
  request<void>(`/users/${id}`, { method: "DELETE" });


export interface AdminCity {
  id: string;
  name: string;
  slug: string;
  state: string;
  isActive: boolean;
  centroidLat: number;
  centroidLng: number;
}

export interface AdminLocality {
  id: string;
  cityId: string;
  name: string;
  slug: string;
  aliases: string[];
  centroidLat: number;
  centroidLng: number;
}

export interface AdminAmenity {
  id: string;
  slug: string;
  label: string;
  category: "utilities" | "safety" | "convenience" | "rules";
}

export const getCities = () => request<AdminCity[]>("/geography/cities");

export const createCity = (city: Omit<AdminCity, "id">) =>
  request<AdminCity>("/geography/cities", {
    method: "POST",
    body: JSON.stringify(city),
  });

export const updateCity = (id: string, patch: Partial<AdminCity>) =>
  request<AdminCity>(`/geography/cities/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deleteCity = (id: string) =>
  request<void>(`/geography/cities/${id}`, { method: "DELETE" });

export const getLocalities = (cityId: string) =>
  request<AdminLocality[]>(`/geography/cities/${cityId}/localities`);

export const createLocality = (locality: Omit<AdminLocality, "id">) =>
  request<AdminLocality>("/geography/localities", {
    method: "POST",
    body: JSON.stringify(locality),
  });

export const updateLocality = (id: string, patch: Partial<AdminLocality>) =>
  request<AdminLocality>(`/geography/localities/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deleteLocality = (id: string) =>
  request<void>(`/geography/localities/${id}`, { method: "DELETE" });

export const getAmenities = () =>
  request<AdminAmenity[]>("/geography/amenities");

export const createAmenity = (amenity: Omit<AdminAmenity, "id">) =>
  request<AdminAmenity>("/geography/amenities", {
    method: "POST",
    body: JSON.stringify(amenity),
  });

export const updateAmenity = (id: string, patch: Partial<AdminAmenity>) =>
  request<AdminAmenity>(`/geography/amenities/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deleteAmenity = (id: string) =>
  request<void>(`/geography/amenities/${id}`, { method: "DELETE" });


export interface AuditEntry {
  id: string;
  moderatorId: string;
  moderatorName: string;
  targetType: string;
  targetId: string;
  action: string;
  note: string;
  createdAt: string;
}

export const getAuditLog = (limit = 100) =>
  request<AuditEntry[]>(`/auditlog?limit=${limit}`);

export const getOpenReports = () => request<Report[]>("/reports");

export const getReport = (id: string) => request<Report>(`/reports/${id}`);

export const resolveReport = (
  id: string,
  outcome: "upheld" | "dismissed",
  note: string,
) =>
  request<Report>(`/reports/${id}/resolve`, {
    method: "POST",
    body: JSON.stringify({ outcome, note }),
  });

export interface VerificationRequest {
  id: string;
  userId: string;
  kind: "phone" | "email" | "governmentid" | "ownership";
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    trustLevel: string;
  };
}

export const getVerificationRequests = () =>
  request<VerificationRequest[]>("/verifications");

export const decideVerification = (
  id: string,
  decision: "approved" | "rejected",
  note: string,
) =>
  request(`/verifications/${id}/decision`, {
    method: "POST",
    body: JSON.stringify({ decision, note }),
  });

export interface LocalityRequest {
  id: string;
  cityId: string;
  requestedBy: string;
  name: string;
  createdAt: string;
  city: {
    id: string;
    name: string;
    slug: string;
    centroidLat: number;
    centroidLng: number;
  } | null;
}

export const getLocalityRequests = () =>
  request<LocalityRequest[]>("/localityrequests");

export const decideLocalityRequest = (
  id: string,
  decision: "approved" | "rejected",
  note: string,
) =>
  request(`/localityrequests/${id}/decision`, {
    method: "POST",
    body: JSON.stringify({ decision, note }),
  });


// ---------------------------------------------------------------------------
// Notifications (Firebase Cloud Messaging)
// ---------------------------------------------------------------------------

export type NotificationType =
  | "CHAT_MESSAGE"
  | "NEW_ENQUIRY"
  | "LISTING_APPROVED"
  | "LISTING_REJECTED"
  | "LISTING_UPDATE"
  | "NEW_MATCHING_LISTING"
  | "SYSTEM_NOTIFICATION"
  | "MARKETING";

export interface NotificationStatus {
  enabled: boolean;
  reachableUsers: number;
}

export interface SendNotificationInput {
  title: string;
  body: string;
  type: NotificationType;
  url?: string;
  target: "all" | "user" | "users";
  userIds?: string[];
  confirmAll?: boolean;
}

export interface SendNotificationResult {
  id: string;
  recipients: number;
  successful: number;
  failed: number;
  invalidTokensRemoved: number;
  status: string;
}

export interface NotificationLog {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  targetType: "all" | "user" | "users";
  targetUserIds: string[];
  url: string | null;
  sentById: string;
  sentByName?: string;
  recipientCount: number;
  successCount: number;
  failureCount: number;
  invalidRemoved: number;
  status: string;
  createdAt: string;
}

export interface NotificationLogDetail extends NotificationLog {
  recipients: { id: string; name: string; email: string | null }[];
}

export const getNotificationStatus = () =>
  request<NotificationStatus>("/notifications/status");

export const sendNotification = (input: SendNotificationInput) =>
  request<SendNotificationResult>("/notifications/send", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const getNotificationHistory = (page = 1, pageSize = 20) =>
  request<Paged<NotificationLog>>(
    `/notifications/history?page=${page}&pageSize=${pageSize}`,
  );

export const getNotificationDetail = (id: string) =>
  request<NotificationLogDetail>(`/notifications/${id}`);

// ─── User activity (listings, chats, reviews, tickets) ──────────────────────

export interface UserActivity {
  listings: {
    id: string;
    slug: string;
    title: string;
    status: string;
    rentPaise: number;
    createdAt: string;
  }[];
  conversations: {
    id: string;
    role: "seeker" | "lister";
    // The API serializer renames `publicEmail` → `email`.
    with: { id: string; name: string; email: string | null };
    listing: { id: string; slug: string; title: string } | null;
    messageCount: number;
    lastMessage: string | null;
    lastMessageAt: string;
    contactShared: boolean;
  }[];
  reviews: {
    id: string;
    overallRating: number;
    comment: string;
    createdAt: string;
    listing: { id: string; slug: string; title: string } | null;
  }[];
  tickets: (SupportTicketSummary & { role: "customer" | "lister" })[];
}

export interface AdminConversation {
  id: string;
  seeker: { id: string; name: string };
  lister: { id: string; name: string };
  listing: { id: string; slug: string; title: string } | null;
  messages: {
    id: string;
    senderId: string;
    senderName: string;
    text: string;
    masked: boolean;
    hidden: boolean;
    createdAt: string;
  }[];
}

export const getUserActivity = (id: string) =>
  request<UserActivity>(`/users/${id}/activity`);

export const getUserConversation = (userId: string, conversationId: string) =>
  request<AdminConversation>(`/users/${userId}/conversations/${conversationId}`);

// ─── Support tickets ────────────────────────────────────────────────────────

export type SupportTicketStatus = "open" | "inprogress" | "closed";
export type SupportChannel = "customer" | "lister";

export const supportCategoryLabels: Record<string, string> = {
  listing: "Listing problem",
  booking: "Visit / booking",
  payment: "Payment or scam",
  account: "Account",
  other: "Other",
};

export const supportStatusLabels: Record<SupportTicketStatus, string> = {
  open: "Open",
  inprogress: "In progress",
  closed: "Closed",
};

export interface SupportTicketSummary {
  id: string;
  reference: string;
  subject: string;
  category: string;
  status: SupportTicketStatus;
  listingId: string | null;
  hasLister: boolean;
  lastMessageAt: string;
  createdAt: string;
  closedAt: string | null;
}

interface Person {
  id: string;
  name: string;
}

// The API serializer renames `publicEmail` → `email` and `publicPhone` → `phone`.
interface ContactPerson extends Person {
  email: string;
  phone: string | null;
}

export interface SupportTicketList {
  counts: Record<SupportTicketStatus, number>;
  items: (SupportTicketSummary & { customer: Person | null; lister: Person | null })[];
}

export interface SupportTicketDetail {
  ticket: SupportTicketSummary;
  customer: ContactPerson | null;
  lister: ContactPerson | null;
  listing: {
    id: string;
    slug: string;
    title: string;
    status: string;
    owner: ContactPerson | null;
  } | null;
  closedBy: Person | null;
  messages: {
    id: string;
    channel: SupportChannel;
    senderRole: "customer" | "lister" | "admin";
    sender: Person | null;
    text: string;
    createdAt: string;
  }[];
}

export const listSupportTickets = (status: SupportTicketStatus | null) =>
  request<SupportTicketList>(`/support/tickets${status ? `?status=${status}` : ""}`);

export const getSupportTicket = (id: string) =>
  request<SupportTicketDetail>(`/support/tickets/${id}`);

export const replySupportTicket = (id: string, channel: SupportChannel, text: string) =>
  request<SupportTicketDetail>(`/support/tickets/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ channel, text }),
  });

export const involveSupportLister = (id: string, question: string) =>
  request<SupportTicketDetail>(`/support/tickets/${id}/involve-lister`, {
    method: "POST",
    body: JSON.stringify({ question }),
  });

export const closeSupportTicket = (id: string) =>
  request<SupportTicketDetail>(`/support/tickets/${id}/close`, { method: "POST" });

export const reopenSupportTicket = (id: string) =>
  request<SupportTicketDetail>(`/support/tickets/${id}/reopen`, { method: "POST" });

// ─── Manual verification ────────────────────────────────────────────────────

export type VerificationKind = "phone" | "email" | "governmentid" | "ownership";

export const verificationLabels: Record<VerificationKind, string> = {
  phone: "Phone number",
  email: "Email address",
  governmentid: "Government ID",
  ownership: "Proof of ownership",
};

export const setUserVerification = (
  userId: string,
  kind: VerificationKind,
  verified: boolean,
  note?: string,
) =>
  request<{ verifications: VerificationKind[] }>(`/verifications/users/${userId}`, {
    method: "POST",
    body: JSON.stringify({ kind, verified, note }),
  });

// ─── Blog ───────────────────────────────────────────────────────────────────

export type BlogPostStatus = "draft" | "published";

export interface AdminBlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  tags: string[];
  authorName: string;
  status: BlogPostStatus;
  /** Published and its publish time has passed. */
  live: boolean;
  publishedAt: string | null;
  updatedAt: string;
  readingMinutes: number;
}

export interface BlogPostInput {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  tags: string[];
  metaTitle: string | null;
  metaDescription: string | null;
  status: BlogPostStatus;
  publishedAt: string | null;
}

export interface AdminBlogPost extends BlogPostInput {
  id: string;
  authorName: string;
  live: boolean;
  createdAt: string;
  updatedAt: string;
}

export const listBlogPosts = () =>
  request<{ items: AdminBlogPostSummary[] }>("/blog/posts");

export const getBlogPost = (id: string) => request<AdminBlogPost>(`/blog/posts/${id}`);

export const createBlogPost = (input: BlogPostInput) =>
  request<AdminBlogPost>("/blog/posts", { method: "POST", body: JSON.stringify(input) });

export const updateBlogPost = (id: string, input: BlogPostInput) =>
  request<AdminBlogPost>(`/blog/posts/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const deleteBlogPost = (id: string) =>
  request<void>(`/blog/posts/${id}`, { method: "DELETE" });

// ─── Facebook + Instagram sharing ───────────────────────────────────────────

export type SocialPlatform = "facebook" | "instagram";

export interface MetaStatus {
  /** META_APP_ID and META_APP_SECRET are set on the API. */
  configured: boolean;
  connected: boolean;
  pageName: string | null;
  instagramUsername: string | null;
  instagramLinked: boolean;
  connectedAt: string | null;
}

export interface BlogSocialShare {
  postId: string;
  platform: SocialPlatform;
  externalId: string;
  url: string | null;
  sharedAt: string;
}

export type ShareOutcome =
  | { ok: true; url: string | null; alreadyShared: boolean }
  | { ok: false; error: string };

export const getMetaStatus = () => request<MetaStatus>("/social/meta");

/** The Facebook login URL; send the browser there. */
export const startMetaConnect = (returnTo: string) =>
  request<{ url: string }>("/social/meta/connect", {
    method: "POST",
    body: JSON.stringify({ returnTo }),
  });

export const disconnectMeta = () => request<void>("/social/meta", { method: "DELETE" });

export const listBlogShares = () => request<{ items: BlogSocialShare[] }>("/social/blog-shares");

export const shareBlogPost = (postId: string) =>
  request<Record<SocialPlatform, ShareOutcome>>(`/social/blog/${postId}/share`, {
    method: "POST",
  });

/**
 * Uploads an image for an article straight to Cloudinary, using the same
 * signed-upload endpoint as listing photos. Returns the https URL.
 */
export async function uploadBlogImage(file: File): Promise<string> {
  const signResponse = await fetch(`${base}/api/uploads/signature`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "image" }),
  });
  const sign = (await signResponse.json().catch(() => null)) as
    | {
        cloudName: string;
        apiKey: string;
        timestamp: number;
        signature: string;
        folder: string;
        assetId: string;
        uploadUrl: string;
        maxBytes: number;
        message?: string;
      }
    | null;

  if (!signResponse.ok || !sign) {
    throw new SuperAdminError(sign?.message ?? "Could not start the upload.", signResponse.status);
  }
  if (file.size > sign.maxBytes) {
    throw new SuperAdminError("That image is too large (max 12 MB).", 400);
  }

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sign.apiKey);
  form.append("timestamp", String(sign.timestamp));
  form.append("signature", sign.signature);
  form.append("folder", sign.folder);
  form.append("public_id", sign.assetId);
  form.append("allowed_formats", "jpg,jpeg,png,webp,heic");
  form.append("invalidate", "true");

  const upload = await fetch(sign.uploadUrl, { method: "POST", body: form });
  const result = (await upload.json().catch(() => null)) as
    | { secure_url?: string; error?: { message?: string } }
    | null;

  if (!upload.ok || !result?.secure_url) {
    throw new SuperAdminError(result?.error?.message ?? "The upload failed.", upload.status);
  }
  return result.secure_url;
}

// ─── Restaurant lead team ────────────────────────────────────────────────────
//
// Lead admins run the restaurant sales team in the lead app (lead/): every
// lead, and the field agent accounts. Only a super admin creates them.

export interface LeadAdmin {
  id: string;
  name: string;
  email: string;
  /** Sent as publicPhone; the serializer unwraps it. */
  phone: string | null;
  role: "leadadmin";
  active: boolean;
  createdAt: string;
  /** Leads assigned to them, all time. */
  total: number;
}

export const getLeadAdmins = () => request<LeadAdmin[]>("/lead-admins");

export const createLeadAdmin = (body: {
  name: string;
  email: string;
  phone: string | null;
  password: string;
}) =>
  request<LeadAdmin>("/lead-admins", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const updateLeadAdmin = (
  id: string,
  body: { name?: string; phone?: string | null; active?: boolean },
) =>
  request<LeadAdmin>(`/lead-admins/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const resetLeadAdminPassword = (id: string, password: string) =>
  request<void>(`/lead-admins/${id}/password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
