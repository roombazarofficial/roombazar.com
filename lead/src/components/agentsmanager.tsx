"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api, ApiError } from "@/lib/api/client";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/format";
import type { TeamMember } from "@/types/lead";

export function AgentsManager({ agents }: { agents: TeamMember[] }) {
  const [creating, setCreating] = useState(agents.length === 0);

  return (
    <div className="space-y-5">
      {creating ? (
        <CreateAgentForm onDone={() => setCreating(false)} />
      ) : (
        <Button onClick={() => setCreating(true)}>+ New agent</Button>
      )}

      {agents.length === 0 ? (
        <p className="text-sm text-ink-muted">No agents yet.</p>
      ) : (
        <ul className="space-y-3">
          {agents.map((agent) => (
            <AgentRow key={agent.id} agent={agent} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CreateAgentForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await api.post("/lead-agents", {
        name,
        email,
        phone: phone ? phone.replace(/\D/g, "").slice(-10) : null,
        password,
      });
      // Shown once, so the admin can hand the login over.
      setCreated({ email: email.trim().toLowerCase(), password });
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setErrors(caught.fields);
        setFormError(caught.message);
      } else setFormError("Could not create the agent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-card border border-line bg-surface p-4 shadow-card" noValidate>
      <h2 className="text-sm font-semibold text-ink">New agent account</h2>
      {created && (
        <div className="rounded-card border border-success/30 bg-success-soft p-3 text-sm text-success">
          Account created. Share these with the agent:
          <br />Email: <strong>{created.email}</strong>
          <br />Password: <strong>{created.password}</strong>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Input label="Mobile" type="tel" prefix="+91" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
        <Input label="Email (login)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Input label="Password" type="text" autoComplete="new-password" hint="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
      </div>
      {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}
      <div className="flex gap-3">
        <Button type="submit" loading={busy} disabled={!name || !email || !password}>Create agent</Button>
        <Button type="button" variant="ghost" onClick={onDone}>Close</Button>
      </div>
    </form>
  );
}

function AgentRow({ agent }: { agent: TeamMember }) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | "password">("view");
  const [name, setName] = useState(agent.name);
  const [phone, setPhone] = useState(agent.phone ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      setMode("view");
      setPassword("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const toggleActive = () => {
    if (agent.active && !window.confirm(`Deactivate ${agent.name}? They will be signed out and cannot sign in.`)) return;
    void run(() => api.patch(`/lead-agents/${agent.id}`, { active: !agent.active }), agent.active ? "Deactivated." : "Reactivated.");
  };

  return (
    <li className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink">
            {agent.name}
            {!agent.active && <Badge tone="danger">Inactive</Badge>}
          </p>
          <p className="text-sm text-ink-muted">{agent.email}{agent.phone && ` · ${agent.phone}`}</p>
        </div>
        <Link href={`/leads?agentId=${agent.id}`} className="text-sm font-medium text-brand-700">
          {agent.total} leads →
        </Link>
      </div>

      <p className="mt-2 text-xs text-ink-subtle">
        {STATUS_ORDER.map((status) => `${STATUS_LABEL[status]} ${agent.counts[status] ?? 0}`).join(" · ")}
      </p>

      {mode === "edit" && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Mobile" prefix="+91" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="flex gap-2 sm:col-span-2">
            <Button size="sm" loading={busy} onClick={() => run(() => api.patch(`/lead-agents/${agent.id}`, { name, phone: phone ? phone.replace(/\D/g, "").slice(-10) : null }), "Saved.")}>Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("view")}>Cancel</Button>
          </div>
        </div>
      )}

      {mode === "password" && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Input label="New password" type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button size="sm" loading={busy} disabled={password.length < 6} onClick={() => run(() => api.post(`/lead-agents/${agent.id}/password`, { password }), `Password changed to "${password}". The agent has been signed out.`)}>Set password</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("view")}>Cancel</Button>
        </div>
      )}

      {mode === "view" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setMode("edit")}>Edit</Button>
          <Button size="sm" variant="secondary" onClick={() => setMode("password")}>Reset password</Button>
          <Button size="sm" variant={agent.active ? "ghost" : "secondary"} loading={busy} onClick={toggleActive}>
            {agent.active ? "Deactivate" : "Reactivate"}
          </Button>
        </div>
      )}

      {notice && <p className="mt-2 text-sm text-success">{notice}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </li>
  );
}
