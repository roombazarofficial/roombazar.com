import type { PlanSection } from "@/types/lead";

/*
  Helpers for the quotation an agent hands a restaurant owner. Nothing here is
  saved: a quotation is a printout of a plan's terms for one lead.
*/

/** Sections paid once, and the ones billed every month when a plan has a monthly fee. */
export const ONE_TIME_SECTIONS: PlanSection[] = ["website", "deployment", "management"];
export const MONTHLY_SECTIONS: PlanSection[] = ["seo", "marketing"];

/** How long a quotation holds, in days, unless the agent changes it. */
export const DEFAULT_VALID_DAYS = 7;

/** "RBQ-261214-4F2A9C": the date and the end of the lead's id, so it is stable for a day. */
export function quotationNumber(leadId: string, date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${String(date.getFullYear()).slice(2)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  return `RBQ-${day}-${leadId.slice(-6).toUpperCase()}`;
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  const ten = TENS[Math.floor(n / 10)] ?? "";
  return n % 10 ? `${ten} ${ONES[n % 10]}` : ten;
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** "Fifteen Thousand Rupees Only", counted the Indian way (lakh, crore). */
export function rupeesInWords(amount: number): string {
  let n = Math.max(0, Math.round(amount));
  if (n === 0) return "Zero Rupees Only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1_000);
  n %= 1_000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return `${parts.join(" ")} Rupees Only`;
}
