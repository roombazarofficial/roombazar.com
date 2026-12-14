"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api/client";
import { formatRupees } from "@/lib/format";
import { PLAN_TIER_LABEL, advanceAmount, commissionAmount } from "@/lib/plans";
import { cn } from "@/lib/utils/classnames";
import { PLAN_TIERS, type LeadPlan, type PlanPricing, type PlanTerms, type PlanTier } from "@/types/lead";

const LOCKED_NOTE = "The plan is fixed once the work starts. A lead admin can change it.";

/**
 * Not decided, Silver, Gold or Platinum, with what the choice means in money.
 * A lead's own tier shows the terms it was sold on, which may differ from the
 * plan as it is today.
 */
export function PlanPicker({
  plans,
  value,
  onChange,
  current,
  locked = false,
  summariseCurrent = true,
  error,
}: {
  plans: LeadPlan[];
  value: PlanTier | null;
  onChange: (tier: PlanTier | null) => void;
  /** The terms the lead already has, if any. */
  current?: PlanTerms | null;
  /** This person may not change it. */
  locked?: boolean;
  /** Off where the lead's own terms are already shown: then only a new pick is summarised. */
  summariseCurrent?: boolean;
  error?: string;
}) {
  const termsFor = (tier: PlanTier): (PlanPricing & { name: string }) | undefined =>
    current?.tier === tier ? current : plans.find((plan) => plan.tier === tier);
  const selected = value ? termsFor(value) : undefined;
  const today = value ? plans.find((plan) => plan.tier === value) : undefined;
  const repriced = current && value === current.tier && today && today.price !== current.price;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Plan">
        {[null, ...PLAN_TIERS].map((tier) => {
          const terms = tier ? termsFor(tier) : undefined;
          const pressed = value === tier;
          return (
            <button
              key={tier ?? "none"}
              type="button"
              onClick={() => onChange(tier)}
              aria-pressed={pressed}
              disabled={locked}
              className={cn(
                "rounded-control border px-3 py-2.5 text-left text-sm transition-colors",
                "disabled:cursor-not-allowed disabled:opacity-60",
                pressed
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-line-strong bg-surface text-ink hover:bg-surface-muted",
              )}
            >
              <span className="block font-medium">{tier ? (terms?.name ?? PLAN_TIER_LABEL[tier]) : "Not decided"}</span>
              <span className="block text-xs tabular-nums opacity-80">
                {terms ? formatRupees(terms.price) : "No plan yet"}
                {terms && terms.monthlyPrice > 0 && ` + ${formatRupees(terms.monthlyPrice)}/mo`}
              </span>
            </button>
          );
        })}
      </div>

      {selected && (summariseCurrent || value !== current?.tier) && (
        <p className="text-xs text-ink-muted">
          {formatRupees(advanceAmount(selected))} advance ({selected.advancePercent}%) ·{" "}
          {formatRupees(selected.price - advanceAmount(selected))} on handover · agent earns{" "}
          {formatRupees(commissionAmount(selected))} when the lead closes
          {selected.monthlyPrice > 0 && (
            <> · then {formatRupees(selected.monthlyPrice)} a month for SEO & digital marketing</>
          )}
        </p>
      )}
      {repriced && (
        <p className="text-xs text-ink-muted">
          Sold at {formatRupees(current.price)}. {today.name} now costs {formatRupees(today.price)}; this lead keeps
          its price.
        </p>
      )}
      {locked && <p className="text-xs text-ink-muted">{LOCKED_NOTE}</p>}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

/** The plan on the lead page: pick it after the meeting without opening the edit form. */
export function PlanForm({
  leadId,
  plans,
  current,
  locked,
}: {
  leadId: string;
  plans: LeadPlan[];
  current: PlanTerms | null;
  locked: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState<PlanTier | null>(current?.tier ?? null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = value !== (current?.tier ?? null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!changed) return;
    setBusy(true);
    setResult(null);
    try {
      await api.patch(`/restaurant-leads/${leadId}`, { planTier: value });
      const name = value ? (plans.find((plan) => plan.tier === value)?.name ?? PLAN_TIER_LABEL[value]) : null;
      setResult({ ok: true, text: name ? `Plan set to ${name}.` : "Plan removed." });
      router.refresh();
    } catch (caught) {
      const text = caught instanceof ApiError ? (caught.fields.planTier ?? caught.message) : "Could not save the plan.";
      setResult({ ok: false, text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <PlanPicker
        plans={plans}
        value={value}
        onChange={(tier) => {
          setValue(tier);
          setResult(null);
        }}
        current={current}
        locked={locked}
        summariseCurrent={false}
      />
      {!locked && (
        <Button type="submit" size="sm" variant="secondary" fullWidth loading={busy} disabled={!changed}>
          {current ? "Change plan" : "Save plan"}
        </Button>
      )}
      {result && (
        <p role="status" className={result.ok ? "text-sm text-success" : "text-sm text-danger"}>
          {result.text}
        </p>
      )}
    </form>
  );
}
