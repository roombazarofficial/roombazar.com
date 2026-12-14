"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LocationButton, type Coordinates } from "@/components/locationbutton";
import { WorkMeter } from "@/components/workmeter";
import { api, ApiError } from "@/lib/api/client";
import {
  FOLLOW_UP_STATUSES,
  STATUS_HINT,
  STATUS_LABEL,
  STATUS_ORDER,
  TYPE_LABEL,
  formatRupees,
  fromDateInput,
  toDateInput,
} from "@/lib/format";
import { cn } from "@/lib/utils/classnames";
import type { Lead, LeadStatus, TeamMember } from "@/types/lead";

interface Props {
  /** Present when editing. */
  lead?: Lead;
  /** Present for lead admins: who the lead can be assigned to. */
  agents?: TeamMember[];
  /** The signed-in person, for "keep it myself". */
  me: { id: string; name: string };
}

type Fields = Record<
  "restaurantName" | "restaurantType" | "ownerName" | "contactPhone" | "area" | "city" | "notInterestedReason" | "nextFollowUpAt" | "notes",
  string
>;

function initialFields(lead?: Lead): Fields {
  return {
    restaurantName: lead?.restaurantName ?? "",
    restaurantType: lead?.restaurantType ?? "",
    ownerName: lead?.ownerName ?? "",
    contactPhone: lead?.contactPhone ?? "",
    area: lead?.area ?? "",
    city: lead?.city ?? "",
    notInterestedReason: lead?.notInterestedReason ?? "",
    nextFollowUpAt: toDateInput(lead?.nextFollowUpAt ?? null),
    notes: lead?.notes ?? "",
  };
}

/** A new lead is still being talked to; Open and Closed come later, from the lead page. */
const NEW_LEAD_STATUSES: LeadStatus[] = ["pending", "interested", "notinterested"];

/**
 * Add or edit a restaurant lead: the few things an agent notes at the door.
 *
 * Only the restaurant name is required. The plan is chosen on the lead page,
 * and work and payments go through Process. Fields this form does not show
 * (photos, documents, email and so on on older leads) are not sent, so the
 * API leaves them as they are.
 */
export function LeadForm({ lead, agents, me }: Props) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(() => initialFields(lead));
  const [status, setStatus] = useState<LeadStatus>(lead?.status ?? "pending");
  const [location, setLocation] = useState<Coordinates | null>(
    lead?.latitude != null && lead.longitude != null ? { latitude: lead.latitude, longitude: lead.longitude } : null,
  );
  const [assignee, setAssignee] = useState(lead?.agentId ?? me.id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (name: keyof Fields) => (event: { target: { value: string } }) =>
    setFields((current) => ({ ...current, [name]: event.target.value }));
  const nameReady = fields.restaurantName.trim().length >= 2;
  const statuses = lead ? STATUS_ORDER : NEW_LEAD_STATUSES;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!nameReady) {
      setErrors({ restaurantName: "Enter the restaurant name" });
      return;
    }

    setBusy(true);
    setErrors({});
    setFormError(null);

    const assignedBefore = lead?.agentId ?? me.id;
    const body = {
      restaurantName: fields.restaurantName,
      restaurantType: fields.restaurantType,
      ownerName: fields.ownerName,
      contactPhone: fields.contactPhone,
      area: fields.area,
      city: fields.city,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      status,
      notInterestedReason: status === "notinterested" ? fields.notInterestedReason : "",
      nextFollowUpAt: FOLLOW_UP_STATUSES.includes(status) ? fromDateInput(fields.nextFollowUpAt) : null,
      notes: fields.notes,
      ...(agents && assignee !== assignedBefore ? { agentId: assignee } : {}),
    };

    try {
      const saved = lead
        ? await api.patch<Lead>(`/restaurant-leads/${lead.id}`, body)
        : await api.post<Lead>("/restaurant-leads", body);
      router.push(`/leads/${saved.id}`);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setErrors(caught.fields);
        setFormError(caught.message);
      } else {
        setFormError("Could not save the lead.");
      }
      setBusy(false);
    }
  }

  const activeAgents = (agents ?? []).filter((agent) => agent.active || agent.id === lead?.agentId);

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {lead?.status === "open" && (
        // Before any field, so nobody opens Process with unsaved edits below.
        <section aria-label="Work in progress" className="space-y-3 rounded-card border border-warning/30 bg-warning-soft p-4">
          <WorkMeter value={lead.workProgress} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink">
              {formatRupees(lead.depositTotal)} <span className="text-ink-muted">received so far</span>
            </p>
            <Link href={`/leads/${lead.id}/process`} className={buttonStyles({ size: "sm" })}>
              Process
            </Link>
          </div>
        </section>
      )}

      <Section title="Restaurant">
        <Input
          label="Restaurant name *"
          value={fields.restaurantName}
          onChange={set("restaurantName")}
          error={errors.restaurantName}
          autoComplete="off"
          required
        />
        <Select
          label="Type"
          value={fields.restaurantType}
          onChange={set("restaurantType")}
          options={[
            { value: "", label: "Not specified" },
            ...Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label })),
          ]}
          error={errors.restaurantType}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Area" placeholder="Sector 62, MG Road…" value={fields.area} onChange={set("area")} error={errors.area} />
          <Input label="City" value={fields.city} onChange={set("city")} error={errors.city} />
        </div>
        <LocationButton value={location} onChange={setLocation} />
      </Section>

      <Section title="Owner">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Owner name" value={fields.ownerName} onChange={set("ownerName")} error={errors.ownerName} autoComplete="off" />
          <Input
            label="Mobile"
            type="tel"
            inputMode="tel"
            prefix="+91"
            placeholder="98765 43210"
            value={fields.contactPhone}
            onChange={set("contactPhone")}
            error={errors.contactPhone}
          />
        </div>
      </Section>

      <Section title="Status">
        <div className={cn("grid grid-cols-2 gap-2", lead ? "sm:grid-cols-5" : "sm:grid-cols-3")} role="group" aria-label="Status">
          {statuses.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStatus(option)}
              aria-pressed={status === option}
              className={cn(
                "rounded-control border px-3 py-2.5 text-sm font-medium transition-colors",
                status === option
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-line-strong bg-surface text-ink hover:bg-surface-muted",
              )}
            >
              {STATUS_LABEL[option]}
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-muted">{STATUS_HINT[status]}</p>
        {errors.status && <p className="text-xs text-danger">{errors.status}</p>}

        {FOLLOW_UP_STATUSES.includes(status) && (
          <Input
            label="Next follow-up"
            type="date"
            value={fields.nextFollowUpAt}
            onChange={set("nextFollowUpAt")}
            error={errors.nextFollowUpAt}
          />
        )}
        {status === "notinterested" && (
          <Input
            label="Why not interested?"
            placeholder="Already has a website, too costly…"
            value={fields.notInterestedReason}
            onChange={set("notInterestedReason")}
            error={errors.notInterestedReason}
          />
        )}
        <Textarea
          label="Notes"
          rows={3}
          maxLength={2000}
          showCount
          placeholder="What the owner said, best time to call…"
          value={fields.notes}
          onChange={set("notes")}
          error={errors.notes}
        />
      </Section>

      {agents && (
        <Section title="Assigned to">
          <Select
            label="Field agent"
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
            options={[
              { value: me.id, label: `Me (${me.name})` },
              ...activeAgents
                .filter((agent) => agent.id !== me.id)
                .map((agent) => ({ value: agent.id, label: agent.active ? agent.name : `${agent.name} (inactive)` })),
            ]}
            error={errors.agentId}
          />
        </Section>
      )}

      {formError && (
        <div role="alert" className="rounded-card border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy} disabled={!nameReady}>
          {lead ? "Save changes" : "Save lead"}
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
      <legend className="px-1 text-sm font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}
