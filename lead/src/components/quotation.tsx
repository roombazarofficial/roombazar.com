"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { buttonStyles } from "@/components/ui/button";
import { formatRupees } from "@/lib/format";
import { PLAN_SECTION_LABEL, PLAN_TIER_LABEL, advanceAmount, featureLine } from "@/lib/plans";
import {
  DEFAULT_VALID_DAYS,
  MONTHLY_SECTIONS,
  ONE_TIME_SECTIONS,
  quotationNumber,
  rupeesInWords,
} from "@/lib/quotation";
import { cn } from "@/lib/utils/classnames";
import type { LeadPlan, PlanPricing, PlanSection, PlanTerms, PlanTier } from "@/types/lead";

export interface QuotationLead {
  id: string;
  restaurantName: string;
  ownerName: string | null;
  contactPhone: string | null;
  email: string | null;
  address: string;
  plan: PlanTerms | null;
}

interface Props {
  lead: QuotationLead;
  plans: LeadPlan[];
  initialTier: PlanTier;
  preparedBy: { name: string; email: string };
  /** Only a lead admin may write a discount on a quotation. */
  canDiscount: boolean;
}

/* Dates on the quotation are India dates, wherever the page was rendered. */
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const PHONE_KEY = "rb-quotation-phone";

const TIER_STYLE: Record<PlanTier, string> = {
  silver: "bg-[linear-gradient(135deg,#eef2f7,#d5dde8)] text-[#2b3a4f]",
  gold: "bg-[linear-gradient(135deg,#fff3cf,#f6d77d)] text-[#5c4300]",
  platinum: "bg-[linear-gradient(135deg,#3b2a8c,#6a4ce2)] text-white",
};

interface LineGroup {
  section: PlanSection;
  /** The number of the group's first line; rows are numbered straight through the quotation. */
  start: number;
  lines: string[];
}

function includedLines(plan: LeadPlan, sections: PlanSection[], start = 1): LineGroup[] {
  let next = start;
  return sections
    .map((section) => plan.features[section].map(featureLine).filter((line) => line.included).map((line) => line.text))
    .map((lines, index) => {
      const group = { section: sections[index] as PlanSection, start: next, lines };
      next += lines.length;
      return group;
    })
    .filter((group) => group.lines.length > 0);
}

const lineCount = (groups: LineGroup[]) => groups.reduce((sum, group) => sum + group.lines.length, 0);

export function Quotation({ lead, plans, initialTier, preparedBy, canDiscount }: Props) {
  const [tier, setTier] = useState<PlanTier>(initialTier);
  const [validDays, setValidDays] = useState(DEFAULT_VALID_DAYS);
  const [discount, setDiscount] = useState(0);
  const [phone, setPhone] = useState("");
  const [today] = useState(() => new Date());

  // The agent's own number is kept on this phone, so it is typed once.
  useEffect(() => {
    setPhone(window.localStorage.getItem(PHONE_KEY) ?? "");
  }, []);

  const plan = plans.find((candidate) => candidate.tier === tier) ?? plans[0];

  const quote = useMemo(() => {
    if (!plan) return null;
    // A lead already sold on this tier keeps the terms it was sold on.
    const pricing: PlanPricing = lead.plan?.tier === tier ? lead.plan : plan;
    const monthly = pricing.monthlyPrice > 0;
    const off = Math.min(Math.max(0, Math.round(discount)), pricing.price);
    const total = pricing.price - off;
    const advance = advanceAmount({ price: total, advancePercent: pricing.advancePercent });
    const oneTime = includedLines(plan, monthly ? ONE_TIME_SECTIONS : [...ONE_TIME_SECTIONS, ...MONTHLY_SECTIONS]);
    return {
      pricing,
      monthly,
      off,
      total,
      advance,
      balance: total - advance,
      oneTime,
      everyMonth: monthly ? includedLines(plan, MONTHLY_SECTIONS, lineCount(oneTime) + 1) : [],
    };
  }, [plan, lead.plan, tier, discount]);

  if (!plan || !quote) {
    return <p className="text-sm text-ink-muted">No plans are set up yet, so there is nothing to quote.</p>;
  }

  const number = quotationNumber(lead.id, today);
  const validTill = new Date(today.getTime() + Math.max(1, validDays) * 86_400_000);
  const planName = plan.name || PLAN_TIER_LABEL[tier];

  function print() {
    const previous = document.title;
    // Chrome names the saved PDF after the title.
    document.title = `Quotation ${number} - ${lead.restaurantName}`;
    window.print();
    document.title = previous;
  }

  const whatsapp = lead.contactPhone
    ? `https://wa.me/91${lead.contactPhone}?text=${encodeURIComponent(
        [
          `Namaste${lead.ownerName ? ` ${lead.ownerName}` : ""},`,
          `RoomBazar quotation ${number} for ${lead.restaurantName}: ${planName} plan.`,
          `Website & setup: ${formatRupees(quote.total)} one-time (${formatRupees(quote.advance)} advance to start).`,
          quote.monthly ? `SEO & digital marketing: ${formatRupees(quote.pricing.monthlyPrice)} every month.` : null,
          `Valid till ${dateFormat.format(validTill)}.`,
          `${preparedBy.name}${phone ? `, ${phone}` : ""}`,
        ]
          .filter(Boolean)
          .join("\n"),
      )}`
    : null;

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Controls: never printed. */}
      <section aria-label="Quotation settings" className="space-y-4 rounded-2xl border border-line bg-surface p-4 print:hidden">
        <div>
          <p className="mb-2 text-sm font-medium text-ink">Plan</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Plan">
            {plans.map((candidate) => (
              <button
                key={candidate.tier}
                type="button"
                role="radio"
                aria-checked={candidate.tier === tier}
                onClick={() => setTier(candidate.tier)}
                className={cn(
                  "h-10 rounded-full border px-4 text-sm font-medium transition-colors",
                  candidate.tier === tier
                    ? "border-transparent bg-[linear-gradient(135deg,#f47230,#d13421)] text-white"
                    : "border-line-strong bg-surface text-ink hover:bg-surface-muted",
                )}
              >
                {candidate.name} · {formatRupees(lead.plan?.tier === candidate.tier ? lead.plan.price : candidate.price)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Valid for (days)"
            type="number"
            inputMode="numeric"
            min={1}
            max={90}
            value={validDays}
            onChange={(event) => setValidDays(Math.min(90, Math.max(1, Number(event.target.value) || 1)))}
          />
          <Input
            label="Your phone number"
            type="tel"
            inputMode="tel"
            placeholder="Shown on the quotation"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              window.localStorage.setItem(PHONE_KEY, event.target.value);
            }}
          />
          {canDiscount && (
            <Input
              label="Discount on one-time price (₹)"
              type="number"
              inputMode="numeric"
              min={0}
              max={quote.pricing.price}
              value={discount || ""}
              placeholder="0"
              onChange={(event) => setDiscount(Number(event.target.value) || 0)}
            />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={print} className={buttonStyles({ size: "sm" })}>
            Print / Save as PDF
          </button>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noreferrer" className={buttonStyles({ size: "sm", variant: "secondary" })}>
              Send summary on WhatsApp
            </a>
          )}
        </div>
        <p className="text-xs text-ink-muted">
          On a phone, choose <span className="font-medium">Save as PDF</span> in the print screen, then send the PDF to the
          owner. Your commission is never shown on the quotation.
        </p>
      </section>

      {/* The quotation itself. */}
      <article
        aria-label="Quotation"
        className="quotation mx-auto max-w-[210mm] overflow-hidden rounded-2xl border border-line bg-white text-[13px] leading-relaxed text-ink shadow-[0_20px_50px_-30px_rgb(23_23_23/0.35)] print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        <header className="relative overflow-hidden bg-[linear-gradient(120deg,#8b1e13_0%,#d13421_55%,#f47230_100%)] px-6 py-6 text-white sm:px-8">
          <span aria-hidden className="absolute -right-10 -top-16 size-48 rounded-full bg-white/10" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Image src="/logo/rb-logo.png" alt="" width={44} height={44} className="size-11 rounded-full bg-white p-0.5" />
              <div>
                <p className="text-xl font-bold tracking-tight">RoomBazar</p>
                <p className="text-xs text-white/80">Websites, SEO & digital marketing for restaurants</p>
                <p className="text-xs text-white/80">www.roombazar.com</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xs font-semibold uppercase tracking-[0.2em] text-white/70">Quotation</p>
              <p className="text-lg font-semibold tabular-nums">{number}</p>
            </div>
          </div>
        </header>

        <div className="space-y-6 px-6 py-6 sm:px-8">
          <dl className="grid grid-cols-2 gap-4 rounded-xl bg-[#f7f4f3] p-4 sm:grid-cols-4">
            <Meta label="Quotation date" value={dateFormat.format(today)} />
            <Meta label="Valid till" value={dateFormat.format(validTill)} />
            <Meta label="Plan" value={<span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", TIER_STYLE[tier])}>{planName}</span>} />
            <Meta label="Advance to start" value={formatRupees(quote.advance)} />
          </dl>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-ink-subtle">Bill to</p>
              <p className="mt-1 text-base font-semibold">{lead.restaurantName}</p>
              {lead.ownerName && <p>{lead.ownerName}</p>}
              {lead.contactPhone && <p className="tabular-nums">Mobile {lead.contactPhone}</p>}
              {lead.email && <p>{lead.email}</p>}
              {lead.address && <p className="text-ink-muted">{lead.address}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-ink-subtle">Prepared by</p>
              <p className="mt-1 text-base font-semibold">{preparedBy.name}</p>
              <p>RoomBazar</p>
              {phone && <p className="tabular-nums">Mobile {phone}</p>}
              <p className="break-all">{preparedBy.email}</p>
            </div>
          </div>

          <ServiceTable
            title={quote.monthly ? "Website & setup · one-time" : "What is included"}
            groups={quote.oneTime}
            amountLabel={formatRupees(quote.pricing.price)}
          />

          {quote.monthly && (
            <ServiceTable
              title="SEO & digital marketing · every month"
              groups={quote.everyMonth}
                amountLabel={`${formatRupees(quote.pricing.monthlyPrice)} / month`}
            />
          )}

          <div className="grid gap-6 sm:grid-cols-[1fr_17rem]">
            <div className="order-2 sm:order-1">
              <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-ink-subtle">Terms & conditions</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-ink-muted">
                <li>
                  {quote.pricing.advancePercent}% of the one-time price is paid as an advance to start the work. The balance is paid when
                  the website is handed over.
                </li>
                <li>
                  RoomBazar provides the hosting. The domain, payment gateway, business email, and Meta and Google accounts are bought by
                  the restaurant in its own name; RoomBazar sets them up and connects them.
                </li>
                {quote.monthly && (
                  <li>
                    SEO & digital marketing is billed every month from the month the website goes live. The paid ad budget is paid by the
                    restaurant.
                  </li>
                )}
                <li>Anything beyond the services listed above is quoted separately.</li>
                <li>Delivery dates depend on the restaurant sending its content (menu, photos, logo) and approvals on time.</li>
                <li>This quotation is valid till {dateFormat.format(validTill)}. Prices are in Indian rupees.</li>
              </ol>
            </div>

            <div className="order-1 space-y-2 rounded-xl border border-line p-4 sm:order-2">
              <Sum label={`${planName} plan, one-time`} value={formatRupees(quote.pricing.price)} />
              {quote.off > 0 && <Sum label="Discount" value={`− ${formatRupees(quote.off)}`} />}
              <div className="border-t border-line pt-2">
                <Sum label="Total, one-time" value={formatRupees(quote.total)} strong />
              </div>
              <p className="text-2xs text-ink-muted">{rupeesInWords(quote.total)}</p>
              <Sum label={`Advance (${quote.pricing.advancePercent}%)`} value={formatRupees(quote.advance)} />
              <Sum label="On handover" value={formatRupees(quote.balance)} />
              {quote.monthly && (
                <div className="rounded-lg bg-[#f7f4f3] p-2">
                  <Sum label="Every month" value={formatRupees(quote.pricing.monthlyPrice)} strong />
                  <p className="text-2xs text-ink-muted">SEO & digital marketing, from go-live</p>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 pt-6">
            <Signature label="For RoomBazar" name={preparedBy.name} />
            <Signature label="Accepted by" name={lead.ownerName ?? lead.restaurantName} />
          </div>
        </div>

        <footer className="border-t border-line bg-[#f7f4f3] px-6 py-3 text-center text-2xs text-ink-muted sm:px-8">
          Thank you for choosing RoomBazar · www.roombazar.com
        </footer>
      </article>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-2xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function ServiceTable({
  title,
  groups,
  amountLabel,
}: {
  title: string;
  groups: LineGroup[];
  amountLabel: string;
}) {
  return (
    <table className="w-full border-collapse break-inside-auto">
      <caption className="sr-only">{title}</caption>
      <thead>
        <tr className="bg-[#2a1712] text-left text-xs text-white">
          <th scope="col" className="w-10 rounded-l-lg px-3 py-2 font-semibold">
            No
          </th>
          <th scope="col" className="px-3 py-2 font-semibold">
            {title}
          </th>
          <th scope="col" className="rounded-r-lg px-3 py-2 text-right font-semibold whitespace-nowrap">
            {amountLabel}
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map((group) => (
          <Group key={group.section} {...group} />
        ))}
      </tbody>
    </table>
  );
}

function Group({ section, start, lines }: LineGroup) {
  return (
    <>
      <tr className="break-inside-avoid">
        <th scope="rowgroup" colSpan={3} className="px-3 pt-3 pb-1 text-left text-2xs font-semibold uppercase tracking-[0.12em] text-brand-700">
          {PLAN_SECTION_LABEL[section]}
        </th>
      </tr>
      {lines.map((line, index) => (
        <tr key={line} className="break-inside-avoid border-b border-line/70">
          <td className="px-3 py-1.5 align-top text-ink-subtle tabular-nums">{start + index}</td>
          <td colSpan={2} className="px-3 py-1.5 align-top">
            {line}
          </td>
        </tr>
      ))}
    </>
  );
}

function Sum({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong && "text-base font-semibold")}>
      <span className={strong ? "" : "text-ink-muted"}>{label}</span>
      <span className="tabular-nums whitespace-nowrap">{value}</span>
    </div>
  );
}

function Signature({ label, name }: { label: string; name: string }) {
  return (
    <div>
      <div className="h-12 border-b border-line-strong" />
      <p className="mt-1 text-xs font-semibold">{label}</p>
      <p className="text-2xs text-ink-muted">{name}</p>
    </div>
  );
}
