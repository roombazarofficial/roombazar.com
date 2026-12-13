import type {
  ActivityKind,
  DocumentKind,
  Granularity,
  LeadStatus,
  LoggedActivityKind,
  PaymentMethod,
  RangeKey,
  RestaurantType,
} from "@/types/lead";

export const STATUS_LABEL: Record<LeadStatus, string> = {
  pending: "Pending",
  interested: "Interested",
  notinterested: "Not interested",
  open: "Open",
  closed: "Closed",
};

/** One line under the status picker, so everyone uses the statuses the same way. */
export const STATUS_HINT: Record<LeadStatus, string> = {
  pending: "No decision yet: the owner has not been met, or is still thinking.",
  interested: "The owner is interested. Set it to Open when the work starts.",
  open: "The deal is agreed and the work has started. Record progress and deposits with Process.",
  closed: "The work is finished. Nothing is left to follow up.",
  notinterested: "The owner said no.",
};

export const STATUS_TONE: Record<LeadStatus, "neutral" | "warning" | "success" | "danger" | "info"> = {
  pending: "neutral",
  interested: "info",
  open: "warning",
  closed: "success",
  notinterested: "danger",
};

/** Pipeline order: a lead moves left to right, or drops out as not interested. */
export const STATUS_ORDER: LeadStatus[] = ["pending", "interested", "open", "closed", "notinterested"];

/** Statuses that still have a next step, and so a follow-up date. */
export const FOLLOW_UP_STATUSES: LeadStatus[] = ["pending", "interested", "open"];

export const TYPE_LABEL: Record<RestaurantType, string> = {
  dinein: "Dine-in restaurant",
  cafe: "Café",
  quickservice: "Quick service / fast food",
  cloudkitchen: "Cloud kitchen",
  bakery: "Bakery",
  dhaba: "Dhaba",
  bar: "Bar / pub",
  sweetshop: "Sweet shop",
  other: "Other",
};

export const KIND_LABEL: Record<ActivityKind, string> = {
  visit: "Visit",
  call: "Phone call",
  note: "Note",
  progress: "Work update",
};

/** What can be logged on the lead page; work updates go through Process. */
export const LOGGED_KINDS: LoggedActivityKind[] = ["visit", "call", "note"];

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  fssai: "FSSAI licence",
  gst: "GST certificate",
  tradelicence: "Trade licence",
  menu: "Menu",
  agreement: "Agreement",
  idproof: "Owner ID proof",
  bankdetails: "Bank details / cheque",
  other: "Other",
};

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  upi: "UPI",
};

export const RANGE_LABEL: Record<RangeKey, string> = {
  "7": "7 days",
  "30": "30 days",
  "90": "90 days",
  all: "All time",
};

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const count = new Intl.NumberFormat("en-IN");

export function formatCount(value: number): string {
  return count.format(value);
}

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  // Both bounds: older Safari throws when only the maximum is below the default 2.
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** "₹1,25,000": whole rupees, grouped the Indian way. */
export function formatRupees(value: number): string {
  return rupees.format(value);
}

export function formatDate(iso: string | null): string {
  return iso ? dateFormat.format(new Date(iso)) : "—";
}

export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

/** "2026-12-20" for an <input type="date">, in the agent's own time zone. */
export function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** An <input type="date"> value as an ISO time at local midday, so it never shifts a day. */
export function fromDateInput(value: string): string | null {
  if (!value) return null;
  return new Date(`${value}T12:00:00`).toISOString();
}

export function isOverdue(iso: string | null): boolean {
  if (!iso) return false;
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return new Date(iso) <= end;
}

/*
  Chart bucket keys are calendar dates ("2026-12-13") or months ("2026-12")
  already in India time. They are formatted in UTC so the browser's own zone
  cannot shift them by a day.
*/
const utc = (key: string) => new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`);
const dayShort = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayWithYear = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Axis tick for a bucket: "13 Dec", or "Dec 26" for a month. */
export function bucketTick(key: string, granularity: Granularity): string {
  return granularity === "month" ? monthShort.format(utc(key)) : dayShort.format(utc(key));
}

/** Tooltip heading for a bucket: "Sun, 13 Dec", "Week of 7 Dec", "December 2026". */
export function bucketTitle(key: string, granularity: Granularity): string {
  if (granularity === "month") return monthLong.format(utc(key));
  if (granularity === "week") return `Week of ${dayShort.format(utc(key))}`;
  return dayLong.format(utc(key));
}

/** "14 Nov – 13 Dec 2026" for the dashboard's range. */
export function dayRange(firstDay: string, lastDay: string): string {
  if (firstDay === lastDay) return dayWithYear.format(utc(lastDay));
  return `${dayShort.format(utc(firstDay))} – ${dayWithYear.format(utc(lastDay))}`;
}

export function percent(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%";
}
