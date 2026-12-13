"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LocationButton, type Coordinates } from "@/components/locationbutton";
import { api, ApiError } from "@/lib/api/client";
import {
  FOLLOW_UP_STATUSES,
  KIND_LABEL,
  LOGGED_KINDS,
  STATUS_HINT,
  STATUS_LABEL,
  STATUS_ORDER,
  fromDateInput,
} from "@/lib/format";
import { cn } from "@/lib/utils/classnames";
import type { LeadStatus, LoggedActivityKind } from "@/types/lead";

/** "I went / I called: here is where the lead stands now." Moves the lead's status. */
export function ActivityForm({ leadId, currentStatus }: { leadId: string; currentStatus: LeadStatus }) {
  const router = useRouter();
  const [kind, setKind] = useState<LoggedActivityKind>("visit");
  // Nothing is assumed about a pending lead: the agent says what happened.
  const [outcome, setOutcome] = useState<LeadStatus | null>(currentStatus === "pending" ? null : currentStatus);
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [reason, setReason] = useState("");
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!outcome) return;
    setBusy(true);
    setErrors({});
    setFormError(null);

    try {
      await api.post(`/restaurant-leads/${leadId}/activities`, {
        kind,
        outcome,
        note,
        nextFollowUpAt: FOLLOW_UP_STATUSES.includes(outcome) ? fromDateInput(followUp) : null,
        notInterestedReason: outcome === "notinterested" ? reason : "",
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
      });
      setNote("");
      setFollowUp("");
      setReason("");
      setLocation(null);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setErrors(caught.fields);
        setFormError(caught.message);
      } else {
        setFormError("Could not save.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Select
        label="What did you do?"
        value={kind}
        onChange={(event) => setKind(event.target.value as LoggedActivityKind)}
        options={LOGGED_KINDS.map((value) => ({ value, label: KIND_LABEL[value] }))}
      />

      <div>
        <p className="mb-1.5 text-sm font-medium text-ink" id="activity-status">
          Status now *
        </p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="activity-status">
          {STATUS_ORDER.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setOutcome(status)}
              aria-pressed={outcome === status}
              className={cn(
                "rounded-control border px-3 py-2.5 text-sm font-medium transition-colors",
                outcome === status
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-line-strong bg-surface text-ink hover:bg-surface-muted",
              )}
            >
              {STATUS_LABEL[status]}
            </button>
          ))}
        </div>
        {outcome && <p className="mt-1.5 text-xs text-ink-muted">{STATUS_HINT[outcome]}</p>}
        {errors.outcome && <p className="mt-1.5 text-xs text-danger">{errors.outcome}</p>}
      </div>

      {outcome === "notinterested" && (
        <Input label="Why not interested?" value={reason} onChange={(event) => setReason(event.target.value)} error={errors.notInterestedReason} />
      )}
      {outcome && FOLLOW_UP_STATUSES.includes(outcome) && (
        <Input
          label="Next follow-up"
          type="date"
          value={followUp}
          onChange={(event) => setFollowUp(event.target.value)}
          error={errors.nextFollowUpAt}
        />
      )}

      <Textarea
        label={kind === "note" ? "Note *" : "What did the owner say? *"}
        rows={3}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={errors.note}
      />

      {kind === "visit" && <LocationButton value={location} onChange={setLocation} />}

      {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}

      <Button type="submit" fullWidth loading={busy} disabled={!outcome || note.trim().length < 2}>
        Save update
      </Button>
    </form>
  );
}
