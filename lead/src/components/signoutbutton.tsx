"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils/classnames";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    // Leave regardless: an already-invalid cookie is often why someone signs out.
    await api.post("/auth/logout").catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className={cn("text-sm font-medium text-ink-muted hover:text-ink disabled:opacity-50", className)}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
