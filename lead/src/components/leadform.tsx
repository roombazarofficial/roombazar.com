"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LocationButton, type Coordinates } from "@/components/locationbutton";
import { PhotoUploader } from "@/components/photouploader";
import { DocumentsUploader } from "@/components/documentsuploader";
import { WorkMeter } from "@/components/workmeter";
import { PlanPicker } from "@/components/planpicker";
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
import { planLocked } from "@/lib/plans";
import { cn } from "@/lib/utils/classnames";
import type { DocumentDraft, Lead, LeadPlan, LeadStatus, PlanTier, TeamMember } from "@/types/lead";

interface Props {
  /** Present when editing. */
  lead?: Lead;
  /** Present for lead admins: who the lead can be assigned to. */
  agents?: TeamMember[];
  /** The website plans the owner can take. */
  plans: LeadPlan[];
  /** The signed-in person, for "keep it myself". */
  me: { id: string; name: string };
}

type Fields = Record<
  | "restaurantName"
  | "restaurantType"
  | "cuisine"
  | "seatingCapacity"
  | "ownerName"
  | "contactPhone"
  | "altPhone"
  | "email"
  | "address"
  | "area"
  | "city"
  | "pincode"
  | "notInterestedReason"
  | "nextFollowUpAt"
  | "notes",
  string
>;

function initialFields(lead?: Lead): Fields {
  return {
    restaurantName: lead?.restaurantName ?? "",
    restaurantType: lead?.restaurantType ?? "",
    cuisine: lead?.cuisine ?? "",
    seatingCapacity: lead?.seatingCapacity?.toString() ?? "",
    ownerName: lead?.ownerName ?? "",
    contactPhone: lead?.contactPhone ?? "",
    altPhone: lead?.altPhone ?? "",
    email: lead?.email ?? "",
    address: lead?.address ?? "",
    area: lead?.area ?? "",
    city: lead?.city ?? "",
    pincode: lead?.pincode ?? "",
    notInterestedReason: lead?.notInterestedReason ?? "",
    nextFollowUpAt: toDateInput(lead?.nextFollowUpAt ?? null),
    notes: lead?.notes ?? "",
  };
}

/** The first error under a list field: "documents", "documents.2.name"… */
function listError(errors: Record<string, string>, field: string): string | undefined {
  return Object.entries(errors).find(([key]) => key === field || key.startsWith(`${field}.`))?.[1];
}

/**
 * Add or edit a restaurant lead.
 *
 * Only the restaurant name is required: agents fill in the owner, number,
 * photos and documents as they get them, often over several visits.
 */
export function LeadForm({ lead, agents, plans, me }: Props) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(() => initialFields(lead));
  const [status, setStatus] = useState<LeadStatus>(lead?.status ?? "pending");
  const [photos, setPhotos] = useState<string[]>(lead?.photoUrls ?? []);
  const [documents, setDocuments] = useState<DocumentDraft[]>(lead?.documents ?? []);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [documentsBusy, setDocumentsBusy] = useState(false);
  const [location, setLocation] = useState<Coordinates | null>(
    lead?.latitude != null && lead.longitude != null
      ? { latitude: lead.latitude, longitude: lead.longitude }
      : null,
  );
  const [assignee, setAssignee] = useState(lead?.agentId ?? me.id);
  const [planTier, setPlanTier] = useState<PlanTier | null>(lead?.plan?.tier ?? null);
  // Lead admins are the ones who see the agent list; only they may change an agreed plan.
  const planFixed = !agents && lead !== undefined && planLocked(lead);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const uploading = photosBusy || documentsBusy;
  const set = (name: keyof Fields) => (event: { target: { value: string } }) =>
    setFields((current) => ({ ...current, [name]: event.target.value }));
  const nameReady = fields.restaurantName.trim().length >= 2;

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
      cuisine: fields.cuisine,
      seatingCapacity: fields.seatingCapacity ? Number(fields.seatingCapacity) : null,
      photoUrls: photos,
      documents: documents.map(({ kind, url, name }) => ({ kind, url, name })),
      ownerName: fields.ownerName,
      contactPhone: fields.contactPhone,
      altPhone: fields.altPhone,
      email: fields.email,
      address: fields.address,
      area: fields.area,
      city: fields.city,
      pincode: fields.pincode,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      status,
      notInterestedReason: status === "notinterested" ? fields.notInterestedReason : "",
      nextFollowUpAt: FOLLOW_UP_STATUSES.includes(status) ? fromDateInput(fields.nextFollowUpAt) : null,
      notes: fields.notes,
      planTier,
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
  const photosError = listError(errors, "photoUrls");
  const documentsError = listError(errors, "documents");

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {lead?.status === "open" ? (
        // Before any field, so nobody opens Process with unsaved edits below.
        <section
          aria-label="Work in progress"
          className="space-y-3 rounded-card border border-warning/30 bg-warning-soft p-4"
        >
          <WorkMeter value={lead.workProgress} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink">
              {formatRupees(lead.depositTotal)} <span className="text-ink-muted">received so far</span>
            </p>
            <Link href={`/leads/${lead.id}/process`} className={buttonStyles({ size: "sm" })}>
              Process
            </Link>
          </div>
          <p className="text-xs text-ink-muted">Process records how much of the work is done and any deposit taken.</p>
        </section>
      ) : (
        <p className="rounded-card border border-info/20 bg-info-soft px-4 py-3 text-sm text-info">
          Only the restaurant name is required. Fill in what you know now and add the rest on a later visit.
        </p>
      )}

      <Section title="Photos" hint="Optional">
        <PhotoUploader value={photos} onChange={setPhotos} onBusyChange={setPhotosBusy} />
        {photosError && <p className="text-xs text-danger">{photosError}</p>}
      </Section>

      <Section title="Restaurant">
        <Input
          label="Restaurant name *"
          value={fields.restaurantName}
          onChange={set("restaurantName")}
          error={errors.restaurantName}
          autoComplete="off"
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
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
          <Input label="Cuisine" placeholder="North Indian, Chinese…" value={fields.cuisine} onChange={set("cuisine")} error={errors.cuisine} />
        </div>
        <Input
          label="Seats"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={fields.seatingCapacity}
          onChange={set("seatingCapacity")}
          error={errors.seatingCapacity}
        />
      </Section>

      <Section title="Owner">
        <Input label="Owner name" value={fields.ownerName} onChange={set("ownerName")} error={errors.ownerName} autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Owner's mobile"
            type="tel"
            inputMode="tel"
            prefix="+91"
            placeholder="98765 43210"
            value={fields.contactPhone}
            onChange={set("contactPhone")}
            error={errors.contactPhone}
            hint="Checked against other leads so nobody visits twice."
          />
          <Input
            label="Alternate mobile"
            type="tel"
            inputMode="tel"
            prefix="+91"
            value={fields.altPhone}
            onChange={set("altPhone")}
            error={errors.altPhone}
          />
        </div>
        <Input label="Email" type="email" value={fields.email} onChange={set("email")} error={errors.email} />
      </Section>

      <Section title="Location">
        <div className="rounded-control border border-line bg-surface-muted p-3">
          <LocationButton value={location} onChange={setLocation} />
          <p className="mt-1 text-xs text-ink-muted">Standing at the restaurant? Tag it so anyone can find it on a map.</p>
        </div>
        <Textarea label="Address" rows={2} className="min-h-0" value={fields.address} onChange={set("address")} error={errors.address} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Area / locality" value={fields.area} onChange={set("area")} error={errors.area} />
          <Input label="City" value={fields.city} onChange={set("city")} error={errors.city} />
          <Input label="Pincode" inputMode="numeric" maxLength={6} value={fields.pincode} onChange={set("pincode")} error={errors.pincode} />
        </div>
      </Section>

      <Section title="Documents" hint="Optional">
        <DocumentsUploader value={documents} onChange={setDocuments} onBusyChange={setDocumentsBusy} />
        {documentsError && <p className="text-xs text-danger">{documentsError}</p>}
      </Section>

      <Section title="Status">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="group" aria-label="Status">
          {STATUS_ORDER.map((option) => (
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
            placeholder="Already on another app, too busy…"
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
          value={fields.notes}
          onChange={set("notes")}
          error={errors.notes}
        />
      </Section>

      <Section title="Plan" hint={planTier ? undefined : "Optional"}>
        <PlanPicker
          plans={plans}
          value={planTier}
          onChange={setPlanTier}
          current={lead?.plan}
          locked={planFixed}
          error={errors.planTier}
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
            hint="The agent who visits the restaurant and updates this lead."
          />
        </Section>
      )}

      {formError && (
        <div role="alert" className="rounded-card border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy} disabled={uploading || !nameReady}>
          {lead ? "Save changes" : "Save lead"}
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
        {uploading && <span className="text-sm text-ink-muted">Waiting for uploads to finish…</span>}
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    // min-w-0: a fieldset otherwise never shrinks below its content, so a long file name widens the page.
    <fieldset className="min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
      <legend className="px-1 text-sm font-semibold text-ink">
        {title}
        {hint && <span className="ml-2 text-xs font-normal text-ink-subtle">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}
