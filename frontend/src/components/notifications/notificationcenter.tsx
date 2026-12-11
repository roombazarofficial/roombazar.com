"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { MessagePayload } from "firebase/messaging";
import { useAuthUi } from "@/store/authuistore";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ASK_PUSH_AFTER_SIGNUP } from "./constants";
import { onForegroundMessage } from "@/lib/firebase/messaging";
import { usePushNotifications } from "./usepushnotifications";

/**
 * Mounted once in the root layout, so it runs on every page — landing page
 * included, not just /dashboard. Four jobs:
 *  - right after sign-up, show a popup asking the new user to allow
 *    notifications; its button opens the browser's permission prompt
 *  - otherwise, a soft "Enable notifications" card for signed-in users who
 *    haven't decided yet
 *  - re-register this browser's push token when permission is already granted
 *  - render foreground messages as an in-app toast instead of a duplicate
 *    browser notification
 */
export function NotificationCenter() {
  const user = useAuthUi((s) => s.user);
  const signedIn = Boolean(user);
  const push = usePushNotifications(signedIn);
  const [justSignedUp, setJustSignedUp] = useState(false);

  // The sign-up flow leaves a flag behind; pick it up once the user is set.
  useEffect(() => {
    if (!signedIn) return;
    try {
      if (sessionStorage.getItem(ASK_PUSH_AFTER_SIGNUP)) {
        sessionStorage.removeItem(ASK_PUSH_AFTER_SIGNUP);
        setJustSignedUp(true);
      }
    } catch {
      /* storage blocked: the soft card still offers it */
    }
  }, [signedIn]);

  if (!signedIn) return null;

  const showSignupPopup =
    justSignedUp && push.available && push.permission === "default" && !push.registered;

  return (
    <>
      <Modal
        open={showSignupPopup}
        onClose={() => setJustSignedUp(false)}
        title="Turn on notifications 🔔"
        description="Your account is ready. Allow notifications so you don't miss anything."
      >
        <ul className="space-y-1.5 text-sm text-ink-muted">
          <li>• New messages from owners and tenants</li>
          <li>• Enquiries on your rooms</li>
          <li>• When your listing is approved</li>
          <li>• Replies to your support tickets</li>
        </ul>
        <p className="mt-3 text-xs text-ink-subtle">
          Your browser will ask you to confirm. You can turn them off any time in Settings.
        </p>
        <div className="mt-5 flex gap-2">
          <Button
            fullWidth
            loading={push.busy}
            onClick={async () => {
              await push.enable();
              setJustSignedUp(false);
            }}
          >
            Allow notifications
          </Button>
          <Button
            variant="ghost"
            disabled={push.busy}
            onClick={() => setJustSignedUp(false)}
          >
            Not now
          </Button>
        </div>
      </Modal>

      {push.showPrompt && !showSignupPopup && !justSignedUp && (
        <NotificationPrompt
          busy={push.busy}
          onEnable={push.enable}
          onDismiss={push.dismissPrompt}
        />
      )}
      {push.registered && <ForegroundToasts />}
    </>
  );
}

function NotificationPrompt({
  busy,
  onEnable,
  onDismiss,
}: {
  busy: boolean;
  onEnable: () => Promise<boolean>;
  onDismiss: () => void;
}) {
  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-card border border-line bg-surface p-4 shadow-overlay md:left-auto md:right-4 md:mx-0">
      <p className="text-sm font-semibold text-ink">
        Stay updated with RoomBazar 🔔
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        Get notified about new messages, enquiries, listing updates and important
        RoomBazar activity.
      </p>
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          loading={busy}
          onClick={() => {
            void onEnable();
          }}
        >
          Enable notifications
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss} disabled={busy}>
          Not now
        </Button>
      </div>
    </div>
  );
}

interface Toast {
  id: number;
  title: string;
  body: string;
  url?: string;
}

function ForegroundToasts() {
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    let cleanup = () => {};
    let mounted = true;

    void onForegroundMessage((payload: MessagePayload) => {
      const data = payload.data ?? {};
      const title = payload.notification?.title ?? data.title ?? "RoomBazar";
      const body = payload.notification?.body ?? data.body ?? "";
      const id = Date.now() + Math.random();
      setToasts((current) => [
        ...current,
        { id, title, body, url: data.url },
      ]);
      setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== id));
      }, 6000);
    }).then((unsub) => {
      if (mounted) cleanup = unsub;
      else unsub();
    });

    return () => {
      mounted = false;
      cleanup();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <button
          key={toast.id}
          type="button"
          onClick={() => {
            setToasts((current) => current.filter((t) => t.id !== toast.id));
            if (toast.url) router.push(toast.url);
          }}
          className="w-full rounded-card border border-line bg-surface p-3 text-left shadow-overlay transition-colors hover:bg-surface-muted"
        >
          <p className="text-sm font-semibold text-ink">{toast.title}</p>
          <p className="mt-0.5 text-sm text-ink-muted">{toast.body}</p>
        </button>
      ))}
    </div>
  );
}
