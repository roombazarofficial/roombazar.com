"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  setUserVerification,
  verificationLabels,
  type VerificationKind,
} from "@/lib/api/superadmin";

const KINDS: VerificationKind[] = ["phone", "email", "governmentid", "ownership"];

const hints: Record<VerificationKind, string> = {
  phone: "Call or WhatsApp the number and confirm it is theirs.",
  email: "Confirm the email address belongs to them.",
  governmentid: "Check an Aadhaar / PAN / DL that matches their name. Do not store the number.",
  ownership: "Check an electricity bill, tax receipt or agreement for the listing address.",
};

/**
 * The four verifications for one user. Super admins verify every account by
 * hand; each one is worth 25% of the user's profile completion.
 */
export function UserVerificationPanel({
  userId,
  initial,
}: {
  userId: string;
  initial: VerificationKind[];
}) {
  const [verified, setVerified] = useState<VerificationKind[]>(initial);
  const [busy, setBusy] = useState<VerificationKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const percent = Math.round((verified.length / KINDS.length) * 100);

  async function toggle(kind: VerificationKind, next: boolean) {
    if (!next && !window.confirm(`Remove ${verificationLabels[kind]} verification?`)) return;

    setBusy(kind);
    setError(null);
    try {
      const result = await setUserVerification(userId, kind, next);
      setVerified(result.verifications.filter((k) => KINDS.includes(k)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update verification");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-6 rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">Verification</h2>
        <p className="text-sm text-ink-muted">
          Profile <span className="font-semibold text-ink">{percent}%</span> complete ·{" "}
          {verified.length} of {KINDS.length} verified
        </p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-sunken">
        <div
          className={percent >= 100 ? "h-full rounded-full bg-success" : "h-full rounded-full bg-brand-600"}
          style={{ width: `${percent}%` }}
        />
      </div>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      <ul className="mt-4 divide-y divide-line">
        {KINDS.map((kind) => {
          const done = verified.includes(kind);
          return (
            <li key={kind} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{verificationLabels[kind]}</p>
                <p className="text-xs text-ink-muted">{hints[kind]}</p>
              </div>
              <div className="flex items-center gap-2">
                {done ? (
                  <>
                    <Badge tone="success">Verified</Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busy === kind}
                      disabled={busy !== null}
                      onClick={() => void toggle(kind, false)}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <>
                    <Badge tone="neutral">Not verified</Badge>
                    <Button
                      size="sm"
                      loading={busy === kind}
                      disabled={busy !== null}
                      onClick={() => void toggle(kind, true)}
                    >
                      Verify
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-ink-subtle">Every change is recorded in the audit log.</p>
    </section>
  );
}
