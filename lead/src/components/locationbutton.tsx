"use client";

import { useState } from "react";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Tags the agent's current position, e.g. standing outside the restaurant. */
export function LocationButton({
  value,
  onChange,
}: {
  value: Coordinates | null;
  onChange: (value: Coordinates | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function locate() {
    if (!("geolocation" in navigator)) {
      setError("This device cannot share its location.");
      return;
    }
    setBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
        setBusy(false);
      },
      () => {
        setError("Location was blocked or unavailable. You can save without it.");
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <div className="text-sm">
      {value ? (
        <p className="flex flex-wrap items-center gap-2 text-success">
          📍 Location tagged ({value.latitude}, {value.longitude})
          <button type="button" className="text-ink-muted underline" onClick={() => onChange(null)}>
            Remove
          </button>
        </p>
      ) : (
        <button
          type="button"
          onClick={locate}
          disabled={busy}
          className="font-medium text-brand-700 underline underline-offset-4 disabled:opacity-50"
        >
          {busy ? "Getting location…" : "📍 Tag my current location"}
        </button>
      )}
      {error && <p className="mt-1 text-xs text-warning">{error}</p>}
    </div>
  );
}
