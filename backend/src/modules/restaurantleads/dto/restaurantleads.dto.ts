import { z } from "zod";
import {
  LEAD_DOCUMENT_KINDS,
  LEAD_PAYMENT_METHODS,
  LOGGED_ACTIVITY_KINDS,
  MAX_LEAD_DOCUMENTS,
  MAX_LEAD_PHOTOS,
  RESTAURANT_LEAD_STATUSES,
  RESTAURANT_TYPES,
} from "src/domain/restaurantlead.entity";
import { LEAD_PLAN_TIERS, commissionAmount } from "src/domain/leadplan.entity";
import { MIN_LENGTH } from "src/modules/auth/password";
import { RANGE_KEYS } from "../leadstats";

const MOBILE = /^[6-9]\d{9}$/;

/**
 * Agents type numbers however the owner says them: "+91 98765 43210",
 * "098765-43210". Stored as the bare ten digits, so duplicate detection and
 * tap-to-call work on one format.
 */
export function normaliseMobile(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits === "" ? null : digits;
}

/** Blank means "not given"; anything else must be a real mobile number. */
const optionalMobile = z
  .string()
  .transform(normaliseMobile)
  .refine((value) => value === null || MOBILE.test(value), {
    message: "Enter a valid 10-digit mobile number",
  })
  .nullable()
  .optional();

/** Blank form fields arrive as "", which should mean "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

// null must be tried first: z.coerce.date() turns null into 1 January 1970.
const optionalDate = z.union([z.null(), z.coerce.date()]).optional();

const latitude = z.number().min(-90).max(90).nullable().optional();
const longitude = z.number().min(-180).max(180).nullable().optional();

/** A file already uploaded to Cloudinary; the service checks it is one of ours. */
const leadDocument = z.object({
  kind: z.enum(LEAD_DOCUMENT_KINDS),
  url: z.string().trim().url().max(500),
  name: z.string().trim().min(1, "Name the document").max(120),
});
export type LeadDocumentInput = z.infer<typeof leadDocument>;

const restaurantName = z
  .string()
  .trim()
  .min(2, "Enter the restaurant name")
  .max(120);

/*
  Only the restaurant name is required. An agent standing in a busy kitchen
  gets the owner's name one day and their number the next; a form that demands
  everything up front is a form that gets skipped.
*/
const leadFields = {
  restaurantName,
  ownerName: optionalText(80),
  contactPhone: optionalMobile,
  altPhone: optionalMobile,
  email: z
    .union([z.string().trim().email("Enter a valid email"), z.literal("").transform(() => null)])
    .nullable()
    .optional(),
  restaurantType: z
    .union([z.enum(RESTAURANT_TYPES), z.literal("").transform(() => null)])
    .nullable()
    .optional(),
  cuisine: optionalText(120),
  seatingCapacity: z.number().int().min(0).max(5000).nullable().optional(),
  photoUrls: z
    .array(z.string().url().max(500))
    .max(MAX_LEAD_PHOTOS, `Up to ${MAX_LEAD_PHOTOS} photos`)
    .optional(),
  documents: z
    .array(leadDocument)
    .max(MAX_LEAD_DOCUMENTS, `Up to ${MAX_LEAD_DOCUMENTS} documents`)
    .optional(),

  address: optionalText(300),
  area: optionalText(120),
  city: optionalText(80),
  pincode: z
    .union([
      z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit pincode"),
      z.literal("").transform(() => null),
    ])
    .nullable()
    .optional(),
  latitude,
  longitude,

  status: z.enum(RESTAURANT_LEAD_STATUSES),
  notInterestedReason: optionalText(500),
  nextFollowUpAt: optionalDate,
  notes: optionalText(2000),

  /** The website plan the owner took; blank or null for none yet. */
  planTier: z
    .union([z.enum(LEAD_PLAN_TIERS), z.literal("").transform(() => null)])
    .nullable()
    .optional(),
};

export const createLeadSchema = z.object({
  ...leadFields,
  status: leadFields.status.default("pending"),
  /** Lead admins only: who the lead is assigned to. Ignored for an agent. */
  agentId: z.string().trim().optional(),
});
export type CreateLeadDto = z.infer<typeof createLeadSchema>;

export const updateLeadSchema = z
  .object({ ...leadFields, agentId: z.string().trim() })
  .partial();
export type UpdateLeadDto = z.infer<typeof updateLeadSchema>;

export const listLeadsSchema = z.object({
  status: z.enum(RESTAURANT_LEAD_STATUSES).optional(),
  query: z.string().trim().max(120).optional(),
  agentId: z.string().trim().optional(),
  /** "1" to show only follow-ups due today or overdue. */
  due: z.enum(["1"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type ListLeadsDto = z.infer<typeof listLeadsSchema>;

export const statsQuerySchema = z.object({
  range: z.enum(RANGE_KEYS).default("30"),
  agentId: z.string().trim().optional(),
});
export type StatsQueryDto = z.infer<typeof statsQuerySchema>;

export const addActivitySchema = z.object({
  // Work updates are not logged here: they have their own endpoint and rules.
  kind: z.enum(LOGGED_ACTIVITY_KINDS),
  outcome: z.enum(RESTAURANT_LEAD_STATUSES),
  note: z.string().trim().min(2, "Write what the owner said").max(2000),
  nextFollowUpAt: optionalDate,
  notInterestedReason: optionalText(500),
  latitude,
  longitude,
});
export type AddActivityDto = z.infer<typeof addActivitySchema>;

/**
 * A work update on an open lead. The rules that span fields (a payment method
 * with an amount, a receipt for card and UPI) are checked in the service,
 * next to the check that the receipt is one of our uploads.
 */
export const addProgressSchema = z.object({
  progress: z
    .number({ invalid_type_error: "Enter how much of the work is done" })
    .int("Use a whole percent")
    .min(0, "Work done cannot be below 0%")
    .max(100, "Work done cannot be above 100%"),
  /** Whole rupees. */
  depositAmount: z
    .union([
      z.null(),
      z
        .number({ invalid_type_error: "Enter the amount in rupees" })
        .int("Enter whole rupees")
        .min(1, "Enter the amount in rupees")
        .max(100_000_000, "That amount looks wrong"),
    ])
    .optional(),
  paymentMethod: z.enum(LEAD_PAYMENT_METHODS).nullable().optional(),
  receiptUrl: z.string().trim().url().max(500).nullable().optional(),
  note: optionalText(2000),
  /** Close the lead with this update; only at 100%. */
  close: z.boolean().optional(),
});
export type AddProgressDto = z.infer<typeof addProgressSchema>;

/** One section of a plan card: blank lines dropped, each line kept short. */
const featureLines = z
  .array(z.string().trim().max(160, "Keep each line to 160 characters"))
  .max(100)
  .transform((lines) => lines.filter((line) => line !== ""))
  .refine((lines) => lines.length <= 25, "Up to 25 lines in a section");

const percentField = (what: string) =>
  z
    .number({ invalid_type_error: `Enter the ${what} percent` })
    .int("Use a whole percent")
    .min(0, "Use 0 to 100")
    .max(100, "Use 0 to 100");

/**
 * A plan as the edit form sends it: always whole, so the checks that span
 * fields (the commission against the price) see every value.
 */
export const updatePlanSchema = z
  .object({
    name: z.string().trim().min(2, "Name the plan").max(40, "Keep the name to 40 characters"),
    tagline: optionalText(160),
    badge: optionalText(30),
    price: z
      .number({ invalid_type_error: "Enter the price in rupees" })
      .int("Enter whole rupees")
      .min(1_000, "The price must be at least ₹1,000")
      .max(10_000_000, "That price looks wrong"),
    advancePercent: percentField("advance"),
    commissionPercent: percentField("commission"),
    commissionBonus: z
      .number({ invalid_type_error: "Enter the bonus in rupees, or 0" })
      .int("Enter whole rupees")
      .min(0, "The bonus cannot be negative")
      .max(1_000_000, "That bonus looks wrong"),
    monthlyPrice: z
      .number({ invalid_type_error: "Enter the monthly price in rupees, or 0" })
      .int("Enter whole rupees")
      .min(0, "The monthly price cannot be negative")
      .max(1_000_000, "That monthly price looks wrong"),
    features: z.object({
      website: featureLines,
      seo: featureLines,
      marketing: featureLines,
      deployment: featureLines,
      management: featureLines,
    }),
  })
  .superRefine((plan, context) => {
    if (commissionAmount(plan) > plan.price) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["commissionBonus"],
        message: "The commission cannot be more than the price",
      });
    }
  });
export type UpdatePlanDto = z.infer<typeof updatePlanSchema>;

export const UPLOAD_PURPOSES = ["photo", "document", "receipt"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export const uploadSignatureSchema = z.object({ purpose: z.enum(UPLOAD_PURPOSES) });
export type UploadSignatureDto = z.infer<typeof uploadSignatureSchema>;

const password = z
  .string()
  .min(MIN_LENGTH, `Use at least ${MIN_LENGTH} characters`)
  .max(200);

/** An agent account (made by a lead admin) or a lead admin (made by a super admin). */
export const createTeamMemberSchema = z.object({
  name: z.string().trim().min(2, "Enter their name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: optionalMobile,
  password,
});
export type CreateTeamMemberDto = z.infer<typeof createTeamMemberSchema>;

export const updateTeamMemberSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: optionalMobile,
  active: z.boolean().optional(),
});
export type UpdateTeamMemberDto = z.infer<typeof updateTeamMemberSchema>;

export const resetPasswordSchema = z.object({ password });
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
