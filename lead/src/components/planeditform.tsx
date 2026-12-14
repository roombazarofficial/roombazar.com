"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api/client";
import { formatRupees } from "@/lib/format";
import { PLAN_SECTIONS, PLAN_SECTION_LABEL, advanceAmount, commissionAmount, commissionRule } from "@/lib/plans";
import type { LeadPlan, PlanSection } from "@/types/lead";

const MAX_LINES = 25;
const MAX_LINE = 160;

const SECTION_HINT: Record<PlanSection, string> = {
  website: "Pages, design, menu, booking or ordering, and one-time setup (Google, social pages).",
  seo: "The SEO work done every month.",
  marketing: "Posts, reels, ads and WhatsApp, every month.",
  deployment: "Domain, hosting, email, when it goes live.",
  management: "Updates and support after launch.",
};

type Fields = Record<
  "name" | "badge" | "tagline" | "price" | "advancePercent" | "commissionPercent" | "commissionBonus" | "monthlyPrice",
  string
>;

/** "40,000", "₹ 40000" or "10%" → a whole number; null if it is not one. */
function wholeNumber(text: string): number | null {
  const cleaned = text.replace(/[\s,₹%]/g, "");
  return /^\d+$/.test(cleaned) ? Number(cleaned) : null;
}

/** Rows to show a section whole on a phone, where long lines wrap; browsers that size to content ignore it. */
function rowsFor(text: string): number {
  const wrapped = text.split("\n").reduce((rows, line) => rows + Math.max(1, Math.ceil(line.length / 38)), 0);
  return Math.min(16, Math.max(3, wrapped + 1));
}

function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** The first server error for a section: "features.seo" or "features.seo.3". */
function sectionError(errors: Record<string, string>, section: PlanSection): string | undefined {
  const key = `features.${section}`;
  return Object.entries(errors).find(([field]) => field === key || field.startsWith(`${key}.`))?.[1];
}

/**
 * Lead admins: what a plan costs, what it includes and what the agent earns.
 * Saving changes the plan for leads that choose it from now on; leads already
 * sold on it keep their terms.
 */
export function PlanEditForm({ plan }: { plan: LeadPlan }) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>({
    name: plan.name,
    badge: plan.badge ?? "",
    tagline: plan.tagline ?? "",
    price: String(plan.price),
    advancePercent: String(plan.advancePercent),
    commissionPercent: String(plan.commissionPercent),
    commissionBonus: String(plan.commissionBonus),
    monthlyPrice: String(plan.monthlyPrice),
  });
  const [features, setFeatures] = useState<Record<PlanSection, string>>(
    () =>
      Object.fromEntries(PLAN_SECTIONS.map((section) => [section, plan.features[section].join("\n")])) as Record<
        PlanSection,
        string
      >,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (name: keyof Fields) => (event: { target: { value: string } }) =>
    setFields((current) => ({ ...current, [name]: event.target.value }));

  const numbers = {
    price: wholeNumber(fields.price),
    advancePercent: wholeNumber(fields.advancePercent),
    commissionPercent: wholeNumber(fields.commissionPercent),
    commissionBonus: wholeNumber(fields.commissionBonus),
    monthlyPrice: wholeNumber(fields.monthlyPrice),
  };
  const preview =
    numbers.price !== null &&
    numbers.advancePercent !== null &&
    numbers.commissionPercent !== null &&
    numbers.commissionBonus !== null &&
    numbers.advancePercent <= 100 &&
    numbers.commissionPercent <= 100
      ? {
          price: numbers.price,
          advancePercent: numbers.advancePercent,
          commissionPercent: numbers.commissionPercent,
          commissionBonus: numbers.commissionBonus,
        }
      : null;

  function check(): Record<string, string> {
    const problems: Record<string, string> = {};
    if (fields.name.trim().length < 2) problems.name = "Name the plan";
    if (numbers.price === null) problems.price = "Enter the price in whole rupees";
    else if (numbers.price < 1_000) problems.price = "The price must be at least ₹1,000";
    if (numbers.advancePercent === null || numbers.advancePercent > 100) problems.advancePercent = "Use 0 to 100";
    if (numbers.commissionPercent === null || numbers.commissionPercent > 100) problems.commissionPercent = "Use 0 to 100";
    if (numbers.commissionBonus === null) problems.commissionBonus = "Enter whole rupees, or 0";
    if (numbers.monthlyPrice === null) problems.monthlyPrice = "Enter whole rupees, or 0";
    if (preview && commissionAmount(preview) > preview.price) {
      problems.commissionBonus = "The commission cannot be more than the price";
    }
    for (const section of PLAN_SECTIONS) {
      const lines = linesOf(features[section]);
      const long = lines.findIndex((line) => line.length > MAX_LINE);
      if (lines.length > MAX_LINES) problems[`features.${section}`] = `Up to ${MAX_LINES} lines in a section`;
      else if (long >= 0) problems[`features.${section}`] = `Line ${long + 1} is over ${MAX_LINE} characters`;
    }
    return problems;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problems = check();
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      setFormError("Some details need fixing");
      return;
    }

    setBusy(true);
    setFormError(null);
    try {
      await api.put(`/lead-plans/${plan.tier}`, {
        name: fields.name,
        badge: fields.badge,
        tagline: fields.tagline,
        price: numbers.price,
        advancePercent: numbers.advancePercent,
        commissionPercent: numbers.commissionPercent,
        commissionBonus: numbers.commissionBonus,
        monthlyPrice: numbers.monthlyPrice,
        features: Object.fromEntries(PLAN_SECTIONS.map((section) => [section, linesOf(features[section])])),
      });
      router.push(`/plans#${plan.tier}`);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setErrors(caught.fields);
        setFormError(caught.message);
      } else {
        setFormError("Could not save the plan.");
      }
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Section title="Plan">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name *" value={fields.name} onChange={set("name")} error={errors.name} maxLength={40} />
          <Input
            label="Badge"
            placeholder="Most popular"
            value={fields.badge}
            onChange={set("badge")}
            error={errors.badge}
            maxLength={30}
            hint="A short label on the card. Leave it empty for none."
          />
        </div>
        <Textarea
          label="One-line pitch"
          rows={2}
          className="min-h-0"
          maxLength={160}
          showCount
          value={fields.tagline}
          onChange={set("tagline")}
          error={errors.tagline}
        />
      </Section>

      <Section title="Price and commission">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="One-time price *"
            prefix="₹"
            inputMode="numeric"
            value={fields.price}
            onChange={set("price")}
            error={errors.price}
            hint="The website and setup. Advance and commission are on this."
          />
          <Input
            label="Every month: SEO & digital marketing"
            prefix="₹"
            inputMode="numeric"
            value={fields.monthlyPrice}
            onChange={set("monthlyPrice")}
            error={errors.monthlyPrice}
            hint="Billed monthly on top of the price. 0 if the plan has no monthly part."
          />
          <Input
            label="Advance *"
            suffix="%"
            inputMode="numeric"
            value={fields.advancePercent}
            onChange={set("advancePercent")}
            error={errors.advancePercent}
            hint="Paid before the work starts; the rest on handover."
          />
          <Input
            label="Agent commission *"
            suffix="%"
            inputMode="numeric"
            value={fields.commissionPercent}
            onChange={set("commissionPercent")}
            error={errors.commissionPercent}
            hint="Of the price, paid to the agent when the lead closes."
          />
          <Input
            label="Commission bonus"
            prefix="₹"
            inputMode="numeric"
            value={fields.commissionBonus}
            onChange={set("commissionBonus")}
            error={errors.commissionBonus}
            hint="Added on top of the percent. 0 for none."
          />
        </div>

        <div className="rounded-control bg-surface-sunken px-3 py-2.5 text-sm text-ink">
          {preview ? (
            <>
              The owner pays <strong className="tabular-nums">{formatRupees(advanceAmount(preview))}</strong> up front and{" "}
              <strong className="tabular-nums">{formatRupees(preview.price - advanceAmount(preview))}</strong> on handover.
              The agent earns <strong className="tabular-nums">{formatRupees(commissionAmount(preview))}</strong> (
              {commissionRule(preview)}).
              {numbers.monthlyPrice !== null && numbers.monthlyPrice > 0 && (
                <>
                  {" "}
                  Then <strong className="tabular-nums">{formatRupees(numbers.monthlyPrice)}</strong> every month for SEO
                  and digital marketing.
                </>
              )}
            </>
          ) : (
            <span className="text-ink-muted">Fill in the price and percents to see what the owner pays and the agent earns.</span>
          )}
        </div>
        <p className="text-xs text-ink-muted">
          Leads already sold on {plan.name} keep the price and commission they were sold on.
        </p>
      </Section>

      <Section title="What it includes" hint="One item per line">
        {PLAN_SECTIONS.map((section) => {
          const count = linesOf(features[section]).length;
          return (
            <Textarea
              key={section}
              label={PLAN_SECTION_LABEL[section]}
              rows={rowsFor(features[section])}
              className="field-sizing-content"
              value={features[section]}
              onChange={(event) => setFeatures((current) => ({ ...current, [section]: event.target.value }))}
              error={sectionError(errors, section)}
              hint={`${SECTION_HINT[section]} Start a line with ✗ to show it as not included, so the plans compare. ${count === 0 ? "Empty shows as “Not included”." : `${count} of ${MAX_LINES} lines.`}`}
            />
          );
        })}
      </Section>

      {formError && (
        <div role="alert" className="rounded-card border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy}>
          Save {fields.name.trim() || "plan"}
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    // min-w-0: a fieldset otherwise never shrinks below its content.
    <fieldset className="min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
      <legend className="px-1 text-sm font-semibold text-ink">
        {title}
        {hint && <span className="ml-2 text-xs font-normal text-ink-subtle">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}
