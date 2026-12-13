"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { DocumentThumb } from "@/components/documentthumb";
import { ApiError } from "@/lib/api/client";
import { fileHref } from "@/lib/cloudinary";
import { DOCUMENT_KIND_LABEL } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { MAX_LEAD_DOCUMENTS, type DocumentDraft, type DocumentKind } from "@/types/lead";

const KIND_OPTIONS = Object.entries(DOCUMENT_KIND_LABEL).map(([value, label]) => ({ value, label }));

interface Pending {
  id: number;
  name: string;
  kind: DocumentKind;
  progress: number;
  error: string | null;
}

/**
 * Licences, menu, agreement, ID proof: a PDF, or a photo of the paper, each
 * saved with what it is. Uploads go straight to Cloudinary (see uploadFile);
 * the lead keeps the kind, the file name and the URL.
 */
export function DocumentsUploader({
  value,
  onChange,
  onBusyChange,
}: {
  value: DocumentDraft[];
  onChange: React.Dispatch<React.SetStateAction<DocumentDraft[]>>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DocumentKind>("fssai");
  const [pending, setPending] = useState<Pending[]>([]);
  const nextId = useRef(0);
  // Batches can overlap; the form stays busy until the last one finishes.
  const activeBatches = useRef(0);
  const room = MAX_LEAD_DOCUMENTS - value.length - pending.filter((item) => !item.error).length;

  async function addFiles(files: FileList | null) {
    const chosen = files ? Array.from(files).slice(0, Math.max(0, room)) : [];
    // Cleared at once, so picking the same file again still fires a change.
    if (inputRef.current) inputRef.current.value = "";
    if (chosen.length === 0) return;

    const batch: Pending[] = chosen.map((file) => ({
      id: nextId.current++,
      name: (file.name || DOCUMENT_KIND_LABEL[kind]).slice(0, 120),
      kind,
      progress: 0,
      error: null,
    }));
    setPending((current) => [...current, ...batch]);
    activeBatches.current += 1;
    onBusyChange?.(true);

    // One at a time: on a weak signal, parallel uploads just all go slowly.
    for (const [index, file] of chosen.entries()) {
      const item = batch[index]!;
      try {
        const url = await uploadFile(file, "document", (progress) =>
          setPending((current) => current.map((row) => (row.id === item.id ? { ...row, progress } : row))),
        );
        onChange((current) => [...current, { kind: item.kind, url, name: item.name }]);
        setPending((current) => current.filter((row) => row.id !== item.id));
      } catch (caught) {
        const message =
          caught instanceof ApiError || caught instanceof Error ? caught.message : "Upload failed.";
        setPending((current) => current.map((row) => (row.id === item.id ? { ...row, error: message } : row)));
      }
    }

    activeBatches.current -= 1;
    onBusyChange?.(activeBatches.current > 0);
  }

  const setKindOf = (url: string, next: DocumentKind) =>
    onChange((current) => current.map((document) => (document.url === url ? { ...document, kind: next } : document)));

  return (
    <div className="space-y-3">
      {(value.length > 0 || pending.length > 0) && (
        <ul className="divide-y divide-line overflow-hidden rounded-control border border-line">
          {value.map((document) => (
            <li key={document.url} className="flex items-center gap-3 p-2">
              <DocumentThumb url={document.url} />
              <div className="min-w-0 flex-1">
                <select
                  aria-label={`Type of ${document.name}`}
                  value={document.kind}
                  onChange={(event) => setKindOf(document.url, event.target.value as DocumentKind)}
                  className="max-w-full rounded-control border border-line-strong bg-surface px-2 py-1 text-sm font-medium text-ink"
                >
                  {KIND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <a
                  href={fileHref(document.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 block truncate text-xs text-ink-muted underline underline-offset-2"
                >
                  {document.name}
                </a>
              </div>
              <button
                type="button"
                onClick={() => onChange((current) => current.filter((item) => item.url !== document.url))}
                className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
                aria-label={`Remove ${document.name}`}
              >
                ✕
              </button>
            </li>
          ))}

          {pending.map((item) => (
            <li key={item.id} className="flex items-center gap-3 bg-surface-muted p-2">
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-control border border-dashed border-line-strong text-lg">
                📄
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">
                  {DOCUMENT_KIND_LABEL[item.kind]} · <span className="font-normal text-ink-muted">{item.name}</span>
                </p>
                {item.error ? (
                  <p className="text-xs text-danger">{item.error}</p>
                ) : (
                  <>
                    <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                      <span className="block h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                    </span>
                    <span className="text-xs text-ink-muted" role="status">
                      Uploading {Math.round(item.progress * 100)}%
                    </span>
                  </>
                )}
              </div>
              {item.error && (
                <button
                  type="button"
                  className="shrink-0 text-xs font-medium text-ink-muted underline"
                  onClick={() => setPending((current) => current.filter((row) => row.id !== item.id))}
                >
                  Dismiss
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {room > 0 ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <Select
            label="Document type"
            value={kind}
            onChange={(event) => setKind(event.target.value as DocumentKind)}
            options={KIND_OPTIONS}
          />
          <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>
            <span aria-hidden>📄</span> Add document
          </Button>
        </div>
      ) : (
        <p className="text-xs text-ink-muted">That is the most one lead can hold. Remove one to add another.</p>
      )}

      {/* No `capture`: phones then offer the camera, the gallery and files. */}
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => void addFiles(event.target.files)}
      />
      <p className="text-xs text-ink-muted">
        FSSAI, GST, licences, menu, agreement. PDF or a photo, up to 10 MB each and {MAX_LEAD_DOCUMENTS} per lead.
      </p>
    </div>
  );
}
