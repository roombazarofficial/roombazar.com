"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";
import { adsenseClient } from "@/lib/ads/adsense";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Loads the AdSense library. Place it only on pages that may show ads: with
 * Auto ads switched on in the AdSense dashboard, Google fills whichever pages
 * load this script, so keeping it off listing pages keeps them ad-free.
 *
 * The fixed id makes Next load it once per visit, however many pages mount it.
 */
export function AdSenseScript() {
  if (!adsenseClient) return null;

  return (
    <Script
      id="adsense-script"
      async
      strategy="afterInteractive"
      crossOrigin="anonymous"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
    />
  );
}

/**
 * One responsive display ad unit. Renders nothing until both the publisher id
 * and this unit's slot id are configured.
 */
export function AdSlot({ slot, className }: { slot: string | null; className?: string }) {
  const ref = useRef<HTMLModElement>(null);
  const requested = useRef(false);

  useEffect(() => {
    const el = ref.current;
    // Strict mode runs effects twice in development; asking Google to fill the
    // same <ins> twice throws "already have ads in them".
    if (!el || requested.current || el.getAttribute("data-adsbygoogle-status")) return;
    requested.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ad blockers and unfilled requests land here. An empty slot is fine.
    }
  }, []);

  if (!adsenseClient || !slot) return null;

  return (
    <div className={className}>
      <p className="mb-1 text-[11px] uppercase tracking-wide text-ink-muted">Advertisement</p>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={adsenseClient}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
