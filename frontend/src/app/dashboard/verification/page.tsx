import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/api/users";
import { profileCompletion, verificationStatus } from "@/lib/verification";
import { ProfileCompletion } from "@/components/dashboard/profilecompletion";

export default async function Page() {
  const user = await getCurrentUser();

  const status = verificationStatus(user);
  const isPhoneVerified = status.phone;
  const isEmailVerified = status.email;
  const isGovIdVerified = status.governmentid;
  const isOwnershipVerified = status.ownership;
  const completion = profileCompletion(user);

  const tiers = [
    {
      id: "phone",
      title: "Phone number",
      description: isPhoneVerified
        ? `Verified (${user?.phone ?? "Active mobile"})`
        : "Confirms you can be reached. Our team will call or message you to confirm it.",
      state: isPhoneVerified ? ("done" as const) : ("available" as const),
      unlocks: "Post up to 2 rooms, message 10 people a day",
    },
    {
      id: "email",
      title: "Email address",
      description: isEmailVerified
        ? `Verified (${user?.email ?? "Active email"})`
        : "Used for alerts and to recover your account. Our team will confirm it.",
      state: isEmailVerified ? ("done" as const) : ("available" as const),
      unlocks: "Digest emails for saved searches",
    },
    {
      id: "governmentid",
      title: "Government ID",
      description: isGovIdVerified
        ? "Verified by the RoomBazar team."
        : "Our team checks an ID that matches your name. We keep the result, never your ID number.",
      state: isGovIdVerified ? ("done" as const) : ("available" as const),
      unlocks: "Verified badge, post up to 5 rooms, higher ranking",
    },
    {
      id: "ownership",
      title: "Proof of ownership",
      description: isOwnershipVerified
        ? "Verified by the RoomBazar team."
        : "Our team checks a utility bill, tax receipt or agreement matching the listing address.",
      state: isOwnershipVerified ? ("done" as const) : ("available" as const),
      unlocks: "Ownership verified badge, the strongest signal on a listing",
    },
  ];

  return (
    <div>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Verification
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          The RoomBazar team verifies every account by hand. Each verification adds 25% to
          your profile, and verified listers get noticeably more enquiries.
        </p>
      </header>

      <ProfileCompletion className="mt-6" {...completion} />

      <ul className="mt-6 space-y-3">
        {tiers.map((tier) => (
          <li
            key={tier.id}
            className="rounded-card border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-medium text-ink">{tier.title}</h2>
                <p className="mt-1 text-sm text-ink-muted">{tier.description}</p>
                <p className="mt-2 text-xs text-ink-subtle">
                  Unlocks: {tier.unlocks}
                </p>
              </div>

              {tier.state === "done" ? (
                <Badge tone="success">Verified</Badge>
              ) : (
                <Badge tone="warning">Pending team review</Badge>
              )}
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-6 rounded-card border border-line bg-surface-muted p-4 text-sm text-ink-muted">
        We store a verification result and your name, never your Aadhaar number.
        Holding that number would be a liability with no benefit to you or to us.
      </p>
    </div>
  );
}
