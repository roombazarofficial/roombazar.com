import type { CurrentUser } from "@/types/user";

export type VerificationStep = "phone" | "email" | "governmentid" | "ownership";

export const VERIFICATION_STEPS: VerificationStep[] = [
  "phone",
  "email",
  "governmentid",
  "ownership",
];

/** Which of the four verifications this user has completed. */
export function verificationStatus(
  user: CurrentUser | null,
): Record<VerificationStep, boolean> {
  const kinds = user?.verifications ?? [];
  return {
    phone: Boolean(user?.phoneVerifiedAt || kinds.includes("phone")),
    email: Boolean(user?.emailVerifiedAt || kinds.includes("email")),
    governmentid: kinds.includes("governmentid"),
    ownership: kinds.includes("ownership"),
  };
}

/**
 * Profile completion: each of the four verifications is worth 25%, so the
 * profile only reads 100% once everything is verified.
 */
export function profileCompletion(user: CurrentUser | null): {
  percent: number;
  done: number;
  total: number;
} {
  const status = verificationStatus(user);
  const done = VERIFICATION_STEPS.filter((step) => status[step]).length;
  const total = VERIFICATION_STEPS.length;
  return { percent: Math.round((done / total) * 100), done, total };
}
