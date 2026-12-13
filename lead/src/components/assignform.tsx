"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Select, type SelectOption } from "@/components/ui/select";
import { api, ApiError } from "@/lib/api/client";
import type { TeamMember } from "@/types/lead";

/** Lead admins: hand the lead to the field agent who will visit it. */
export function AssignForm({
  leadId,
  current,
  agents,
  me,
}: {
  leadId: string;
  current: { id: string; name: string };
  agents: TeamMember[];
  me: { id: string; name: string };
}) {
  const router = useRouter();
  const [value, setValue] = useState(current.id);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const options: SelectOption[] = [{ value: me.id, label: `Me (${me.name})` }];
  for (const agent of agents) {
    if (agent.id === me.id) continue;
    if (agent.active) options.push({ value: agent.id, label: agent.name });
    else if (agent.id === current.id) options.push({ value: agent.id, label: `${agent.name} (inactive)` });
  }
  // Kept by another lead admin, say: still shown, so the select never lies.
  if (!options.some((option) => option.value === current.id)) {
    options.push({ value: current.id, label: current.name });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (value === current.id) return;
    setBusy(true);
    setResult(null);
    try {
      await api.patch(`/restaurant-leads/${leadId}`, { agentId: value });
      const name = options.find((option) => option.value === value)?.label ?? "them";
      setResult({ ok: true, text: `Assigned to ${name}.` });
      router.refresh();
    } catch (caught) {
      const text = caught instanceof ApiError ? (caught.fields.agentId ?? caught.message) : "Could not assign the lead.";
      setResult({ ok: false, text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Select
        label="Field agent"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setResult(null);
        }}
        options={options}
      />
      <Button type="submit" size="sm" variant="secondary" fullWidth loading={busy} disabled={value === current.id}>
        Assign
      </Button>
      {result && (
        <p role="status" className={result.ok ? "text-sm text-success" : "text-sm text-danger"}>
          {result.text}
        </p>
      )}
    </form>
  );
}
