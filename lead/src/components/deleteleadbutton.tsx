"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api/client";

export function DeleteLeadButton({ leadId, name }: { leadId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete "${name}" and its whole history? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await api.delete(`/restaurant-leads/${leadId}`);
      router.push("/leads");
      router.refresh();
    } catch (caught) {
      window.alert(caught instanceof ApiError ? caught.message : "Could not delete.");
      setBusy(false);
    }
  }

  // Outlined, not solid: it sits beside the solid Process button and must not look like it.
  return (
    <Button variant="secondary" size="sm" onClick={remove} loading={busy} className="text-danger hover:bg-danger-soft">
      Delete
    </Button>
  );
}
