"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  disconnectMeta,
  shareBlogPost,
  startMetaConnect,
  type BlogSocialShare,
  type MetaStatus,
  type ShareOutcome,
  type SocialPlatform,
} from "@/lib/api/superadmin";

const LABEL: Record<SocialPlatform, string> = { facebook: "Facebook", instagram: "Instagram" };

function message(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

/** Sends the browser to Facebook to log in; it comes back to this page afterwards. */
async function connect(onError: (text: string) => void) {
  try {
    const returnTo = `${window.location.origin}${window.location.pathname}`;
    const { url } = await startMetaConnect(returnTo);
    window.location.assign(url);
  } catch (caught) {
    onError(message(caught, "Could not start the Facebook login"));
  }
}

/** Which Facebook Page and Instagram account posts go to, with connect / disconnect. */
export function SocialConnectionBar({
  status,
  notice,
  onChange,
}: {
  status: MetaStatus | null;
  notice: { tone: "success" | "danger"; text: string } | null;
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!status) return null;

  return (
    <div className="mt-4 rounded-card border border-line bg-surface p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-ink">Instagram &amp; Facebook</p>
          <p className="mt-0.5 text-ink-muted">
            {!status.configured
              ? "Not set up on the server yet: add META_APP_ID and META_APP_SECRET to the API."
              : !status.connected
                ? "Not connected. Log in once with the Facebook account that manages the RoomBazar page."
                : `Posting to ${status.pageName}` +
                  (status.instagramLinked
                    ? ` and Instagram${status.instagramUsername ? ` @${status.instagramUsername}` : ""}.`
                    : ". No Instagram account is linked to this page.")}
          </p>
        </div>
        {status.configured &&
          (status.connected ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm("Disconnect Facebook and Instagram? You can connect again any time.")) return;
                setBusy(true);
                try {
                  await disconnectMeta();
                  onChange();
                } catch (caught) {
                  setError(message(caught, "Could not disconnect"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Disconnect
            </Button>
          ) : (
            <Button size="sm" onClick={() => connect(setError)}>
              Connect with Facebook
            </Button>
          ))}
      </div>
      {notice && (
        <p className={notice.tone === "success" ? "mt-2 text-success" : "mt-2 text-danger"}>{notice.text}</p>
      )}
      {error && <p className="mt-2 text-danger">{error}</p>}
    </div>
  );
}

/**
 * One button per live article. Not connected yet: it starts the Facebook
 * login. Connected: it posts to Facebook and Instagram, skipping any platform
 * the article is already on.
 */
export function ShareToSocialButton({
  postId,
  postTitle,
  status,
  shares,
  onShared,
}: {
  postId: string;
  postTitle: string;
  status: MetaStatus | null;
  shares: BlogSocialShare[];
  onShared: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<SocialPlatform, ShareOutcome> | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!status?.configured) return null;

  const sharedTo = new Map(shares.map((share) => [share.platform, share]));
  const wanted: SocialPlatform[] = status.instagramLinked ? ["facebook", "instagram"] : ["facebook"];
  const everywhere = status.connected && wanted.every((platform) => sharedTo.has(platform));

  const onClick = async () => {
    setError(null);
    if (!status.connected) {
      await connect(setError);
      return;
    }
    if (!window.confirm(`Post "${postTitle}" to Instagram and Facebook now?`)) return;

    setBusy(true);
    try {
      setResults(await shareBlogPost(postId));
      onShared();
    } catch (caught) {
      setError(message(caught, "Could not share the article"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {!everywhere && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={onClick}>
            {busy
              ? "Posting…"
              : !status.connected
                ? "Log in to post on Instagram & Facebook"
                : sharedTo.size > 0
                  ? "Post to the rest"
                  : "Post to Instagram & Facebook"}
          </Button>
        )}
        {[...sharedTo.values()].map((share) =>
          share.url ? (
            <a
              key={share.platform}
              href={share.url}
              target="_blank"
              rel="noreferrer"
              className="text-success underline underline-offset-4"
            >
              On {LABEL[share.platform]} ✓
            </a>
          ) : (
            <span key={share.platform} className="text-success">
              On {LABEL[share.platform]} ✓
            </span>
          ),
        )}
      </div>
      {results &&
        (Object.entries(results) as [SocialPlatform, ShareOutcome][])
          .filter(([, outcome]) => !outcome.ok)
          .map(([platform, outcome]) => (
            <p key={platform} className="mt-1 text-danger">
              {LABEL[platform]}: {outcome.ok ? "" : outcome.error}
            </p>
          ))}
      {error && <p className="mt-1 text-danger">{error}</p>}
    </div>
  );
}
