"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/emptystate";
import {
  createLeadAdmin,
  getLeadAdmins,
  resetLeadAdminPassword,
  updateLeadAdmin,
  type LeadAdmin,
} from "@/lib/api/superadmin";

/** Where lead admins sign in. Shown so the credentials can be handed over whole. */
const leadApp = process.env.NEXT_PUBLIC_LEAD_APP_URL ?? "http://localhost:3200";

const message = (caught: unknown, fallback: string) =>
  caught instanceof Error ? caught.message : fallback;

/** Digits and letters without look-alikes (0/O, 1/l/I), for reading out over the phone. */
function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("");
}

/**
 * Lead admin accounts: the people who run the restaurant sales team.
 *
 * A lead admin signs in to the lead app, creates the field agent accounts and
 * manages every lead. They cannot open this console.
 */
export function LeadAdminsManager() {
  const [admins, setAdmins] = useState<LeadAdmin[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setAdmins(await getLeadAdmins());
      setLoadError(null);
    } catch (caught) {
      setLoadError(message(caught, "Could not load lead admins."));
      setAdmins((current) => current ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4">
        <p className="text-sm text-ink-muted">
          Lead app: <a href={leadApp} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline">{leadApp}</a>
        </p>
        {!creating && <Button onClick={() => setCreating(true)}>+ New lead admin</Button>}
      </div>

      {creating && (
        <CreateForm
          onClose={() => setCreating(false)}
          onCreated={() => void load()}
        />
      )}

      {loadError && (
        <div role="alert" className="rounded-card border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          {loadError}
        </div>
      )}

      {admins === null ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : admins.length === 0 ? (
        <EmptyState
          title="No lead admins yet"
          description="Create one to run the restaurant sales team. They will then create the field agent accounts themselves."
        />
      ) : (
        <ul className="space-y-3">
          {admins.map((admin) => (
            <AdminRow key={admin.id} admin={admin} onChanged={() => void load()} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CreateForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState(generatePassword);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createLeadAdmin({ name, email, phone: phone.trim() || null, password });
      // Shown once, so the account can be handed over; it is not retrievable later.
      setCreated({ email: email.trim().toLowerCase(), password });
      setName("");
      setEmail("");
      setPhone("");
      setPassword(generatePassword());
      onCreated();
    } catch (caught) {
      setError(message(caught, "Could not create the lead admin."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-card border border-line bg-surface p-5 shadow-card" noValidate>
      <h2 className="text-base font-semibold text-ink">New lead admin</h2>

      {created && (
        <div className="rounded-card border border-success/30 bg-success-soft p-4 text-sm text-success">
          <p className="font-semibold">Account created. Share these with them now; the password is not shown again.</p>
          <dl className="mt-2 grid grid-cols-[6rem_1fr] gap-1 text-ink">
            <dt className="text-ink-muted">Sign in at</dt>
            <dd className="break-all">{leadApp}/login</dd>
            <dt className="text-ink-muted">Email</dt>
            <dd className="break-all font-medium">{created.email}</dd>
            <dt className="text-ink-muted">Password</dt>
            <dd className="font-mono font-medium">{created.password}</dd>
          </dl>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label="Mobile (optional)" type="tel" prefix="+91" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Input label="Email (their login)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input
          label="Password"
          type="text"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 6 characters. A random one is filled in for you."
          suffix={
            <button type="button" onClick={() => setPassword(generatePassword())} className="text-xs font-medium text-brand-700">
              New
            </button>
          }
        />
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <div className="flex gap-3">
        <Button type="submit" loading={busy} disabled={name.trim().length < 2 || !email.trim() || password.length < 6}>
          Create lead admin
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </form>
  );
}

function AdminRow({ admin, onChanged }: { admin: LeadAdmin; onChanged: () => void }) {
  const [mode, setMode] = useState<"view" | "edit" | "password">("view");
  const [name, setName] = useState(admin.name);
  const [phone, setPhone] = useState(admin.phone ?? "");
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
      onChanged();
    } catch (caught) {
      setError(message(caught, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  function toggleActive() {
    if (admin.active && !window.confirm(`Deactivate ${admin.name}? They are signed out at once and cannot sign in.`)) {
      return;
    }
    void run(
      () => updateLeadAdmin(admin.id, { active: !admin.active }),
      admin.active ? "Deactivated and signed out." : "Reactivated.",
    );
  }

  return (
    <li className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
            {admin.name}
            <Badge tone={admin.active ? "success" : "danger"}>{admin.active ? "Active" : "Inactive"}</Badge>
          </p>
          <p className="break-all text-sm text-ink-muted">
            {admin.email}
            {admin.phone && ` · ${admin.phone}`}
          </p>
        </div>
        <p className="text-xs text-ink-subtle">
          Since {new Date(admin.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          {admin.total > 0 && ` · ${admin.total} leads of their own`}
        </p>
      </div>

      {mode === "edit" && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Mobile" prefix="+91" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="flex gap-2 sm:col-span-2">
            <Button
              size="sm"
              loading={busy}
              disabled={name.trim().length < 2}
              onClick={() => run(() => updateLeadAdmin(admin.id, { name, phone: phone.trim() || null }), "Saved.")}
            >
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("view")}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {mode === "password" && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Input
              label="New password"
              type="text"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              suffix={
                <button type="button" onClick={() => setPassword(generatePassword())} className="text-xs font-medium text-brand-700">
                  New
                </button>
              }
            />
          </div>
          <Button
            size="sm"
            loading={busy}
            disabled={password.length < 6}
            onClick={() =>
              run(
                () => resetLeadAdminPassword(admin.id, password),
                `Password changed to "${password}". They have been signed out everywhere.`,
              )
            }
          >
            Set password
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("view")}>
            Cancel
          </Button>
        </div>
      )}

      {mode === "view" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              // Start from what is saved, not from an earlier cancelled edit.
              setName(admin.name);
              setPhone(admin.phone ?? "");
              setMode("edit");
            }}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setPassword(generatePassword());
              setMode("password");
            }}
          >
            Reset password
          </Button>
          <Button size="sm" variant={admin.active ? "ghost" : "secondary"} loading={busy} onClick={toggleActive}>
            {admin.active ? "Deactivate" : "Reactivate"}
          </Button>
        </div>
      )}

      {notice && <p className="mt-2 text-sm text-success">{notice}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </li>
  );
}
