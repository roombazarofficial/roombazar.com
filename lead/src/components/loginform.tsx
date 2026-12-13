"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api/client";
import { LEAD_TEAM_ROLES, type SignedInUser } from "@/types/lead";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const { user } = await api.post<{ user: SignedInUser }>("/auth/login", {
        email: email.trim(),
        password,
      });

      // A valid account with the wrong role would otherwise land on empty screens.
      if (!LEAD_TEAM_ROLES.includes(user.role)) {
        await api.post("/auth/logout").catch(() => undefined);
        setError(`${user.email} is not a field agent or lead admin account.`);
        setBusy(false);
        return;
      }

      const next = searchParams.get("next");
      router.push(next && next.startsWith("/") ? next : "/");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Sign in failed.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Input
        label="Email"
        type="email"
        autoComplete="username"
        autoFocus
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Input
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        suffix={
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            className="text-xs font-medium text-ink-muted hover:text-ink"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        }
      />
      {error && (
        <div role="alert" className="rounded-card border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          {error}
        </div>
      )}
      <Button type="submit" size="lg" fullWidth loading={busy} disabled={!email.trim() || !password}>
        Sign in
      </Button>
    </form>
  );
}
