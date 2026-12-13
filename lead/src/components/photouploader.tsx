"use client";

import { useRef, useState } from "react";
import { LeadPhoto } from "@/components/leadphoto";
import { ApiError } from "@/lib/api/client";
import { uploadFile } from "@/lib/upload";
import { MAX_LEAD_PHOTOS as MAX_PHOTOS } from "@/types/lead";

interface Pending {
  id: number;
  name: string;
  progress: number;
  error: string | null;
}

/**
 * Storefront, menu, signage: photos go from the phone straight to Cloudinary
 * (see uploadFile), then only their URLs are saved on the lead.
 */
export function PhotoUploader({
  value,
  onChange,
  onBusyChange,
}: {
  value: string[];
  onChange: React.Dispatch<React.SetStateAction<string[]>>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const nextId = useRef(0);
  // Batches can overlap (pick more photos while some still upload); the form is
  // busy until the last one finishes.
  const activeBatches = useRef(0);
  const room = MAX_PHOTOS - value.length - pending.filter((item) => !item.error).length;

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const chosen = Array.from(files).slice(0, Math.max(0, room));
    if (chosen.length === 0) return;

    const batch = chosen.map((file) => ({ id: nextId.current++, name: file.name, progress: 0, error: null }));
    setPending((current) => [...current, ...batch]);
    activeBatches.current += 1;
    onBusyChange?.(true);

    // One at a time: on a weak signal, parallel uploads just all go slowly.
    for (const [index, file] of chosen.entries()) {
      const id = batch[index]!.id;
      try {
        const url = await uploadFile(file, "photo", (progress) =>
          setPending((current) => current.map((item) => (item.id === id ? { ...item, progress } : item))),
        );
        onChange((current) => [...current, url]);
        setPending((current) => current.filter((item) => item.id !== id));
      } catch (caught) {
        const message =
          caught instanceof ApiError || caught instanceof Error ? caught.message : "Upload failed.";
        setPending((current) => current.map((item) => (item.id === id ? { ...item, error: message } : item)));
      }
    }

    activeBatches.current -= 1;
    onBusyChange?.(activeBatches.current > 0);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((url, index) => (
          <li key={url} className="relative aspect-square overflow-hidden rounded-control border border-line bg-surface-sunken">
            <LeadPhoto src={url} alt={`Photo ${index + 1}`} sizes="(min-width: 640px) 160px, 33vw" />
            <button
              type="button"
              onClick={() => onChange((current) => current.filter((item) => item !== url))}
              className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-ink/70 text-sm text-ink-inverse hover:bg-ink"
              aria-label={`Remove photo ${index + 1}`}
            >
              ✕
            </button>
          </li>
        ))}

        {pending.map((item) => (
          <li
            key={item.id}
            className="flex aspect-square flex-col items-center justify-center gap-2 rounded-control border border-dashed border-line-strong bg-surface-muted p-2 text-center"
          >
            {item.error ? (
              <>
                <p className="text-xs text-danger">{item.error}</p>
                <button
                  type="button"
                  className="text-xs font-medium text-ink-muted underline"
                  onClick={() => setPending((current) => current.filter((row) => row.id !== item.id))}
                >
                  Dismiss
                </button>
              </>
            ) : (
              <>
                <span className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                  <span className="block h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                </span>
                <span className="text-xs text-ink-muted" role="status">
                  Uploading {Math.round(item.progress * 100)}%
                </span>
              </>
            )}
          </li>
        ))}

        {room > 0 && (
          <li>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-control border border-dashed border-line-strong bg-surface text-ink-muted transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <span aria-hidden className="text-2xl leading-none">📷</span>
              <span className="text-xs font-medium">Add photo</span>
            </button>
          </li>
        )}
      </ul>

      {/* No `capture`: phones then offer both the camera and the gallery. */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => void addFiles(event.target.files)}
      />
      <p className="mt-2 text-xs text-ink-muted">
        Storefront, menu board, signage. Up to {MAX_PHOTOS} photos.
      </p>
    </div>
  );
}
