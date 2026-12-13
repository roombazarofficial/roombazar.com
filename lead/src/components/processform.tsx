"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentThumb } from "@/components/documentthumb";
import { WorkMeter } from "@/components/workmeter";
import { METER } from "@/components/charts/palette";
import { api, ApiError } from "@/lib/api/client";
import { fileHref } from "@/lib/cloudinary";
import { PAYMENT_LABEL, formatRupees } from "@/lib/format";
import { planMoney } from "@/lib/plans";
import { uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils/classnames";
import type { Lead, PaymentMethod } from "@/types/lead";

const METHODS: PaymentMethod[] = ["cash", "card", "upi"];
const QUICK = [25, 50, 75, 100];
const MAX_AMOUNT = 100_000_000;

/** "5,000" or "₹ 5000" → 5000. Whole rupees only; empty means no deposit. */
function parseAmount(text: string): { value: number | null; error?: string } {
  const cleaned = text.replace(/[\s,₹]/g, "");
  if (cleaned === "") return { value: null };
  if (!/^\d+$/.test(cleaned)) return { value: null, error: "Enter whole rupees, like 5000" };
  const value = Number(cleaned);
  if (value === 0) return { value: null, error: "Leave it empty if no money was taken" };
  if (value > MAX_AMOUNT) return { value: null, error: "That amount looks wrong" };
  return { value };
}

/**
 * A work update on an open lead: how much of the work is done now, and any
 * deposit taken with it. Card and UPI payments need their receipt; cash may
 * have one. At 100% the update can close the lead.
 */
export function ProcessForm({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [progress, setProgress] = useState(lead.workProgress);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [note, setNote] = useState("");
  const [close, setClose] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const deposit = parseAmount(amount);
  const closing = close && progress === 100;
  const receiptRequired = method === "card" || method === "upi";
  const unchanged = progress === lead.workProgress && amount.trim() === "" && note.trim() === "" && !closing;
  const money = lead.plan ? planMoney(lead.plan, lead.depositTotal) : null;
  // What would still be owed once this deposit is saved.
  const balanceAfter = lead.plan ? Math.max(0, lead.plan.price - lead.depositTotal - (deposit.value ?? 0)) : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();

    const problems: Record<string, string> = {};
    if (deposit.error) problems.depositAmount = deposit.error;
    if (deposit.value && !method) problems.paymentMethod = "Pick cash, card or UPI";
    if (deposit.value && receiptRequired && !receiptUrl) {
      problems.receiptUrl = `Upload the ${method === "upi" ? "UPI" : "card"} receipt`;
    }
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      setFormError("Some details need fixing");
      return;
    }

    setBusy(true);
    setFormError(null);
    try {
      await api.post(`/restaurant-leads/${lead.id}/progress`, {
        progress,
        depositAmount: deposit.value,
        paymentMethod: deposit.value ? method : null,
        receiptUrl: deposit.value ? receiptUrl : null,
        note,
        close: closing,
      });
      router.push(`/leads/${lead.id}`);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setErrors(caught.fields);
        setFormError(caught.message);
      } else {
        setFormError("Could not save the work update.");
      }
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <section aria-label="So far" className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
        <WorkMeter value={lead.workProgress} label="Work done so far" />
        <p className="text-sm text-ink">
          {formatRupees(lead.depositTotal)} <span className="text-ink-muted">received so far</span>
          {lead.plan && <span className="text-ink-muted"> of {formatRupees(lead.plan.price)}</span>}
        </p>
        {lead.plan && money ? (
          <p className="text-sm text-ink-muted">
            {lead.plan.name} plan · advance {formatRupees(money.advance)} ({lead.plan.advancePercent}%)
            {money.advanceDue === 0 ? (
              <span className="font-medium text-success"> received ✓</span>
            ) : (
              <span className="font-medium text-warning">, {formatRupees(money.advanceDue)} still due</span>
            )}
          </p>
        ) : (
          <p className="text-sm text-ink-muted">No plan chosen yet: pick it on the lead page to track the advance.</p>
        )}
      </section>

      <Section title="Work done now">
        <div className="flex items-baseline justify-between gap-3">
          <output htmlFor="work-progress" className="text-3xl font-semibold tabular-nums tracking-tight text-ink">
            {progress}%
          </output>
          {progress !== lead.workProgress && (
            <span className="text-xs text-ink-muted">was {lead.workProgress}%</span>
          )}
        </div>
        <input
          id="work-progress"
          type="range"
          min={0}
          max={100}
          step={5}
          value={progress}
          onChange={(event) => setProgress(Number(event.target.value))}
          aria-label="Work done, in percent"
          aria-valuetext={`${progress}%`}
          className="h-10 w-full cursor-pointer"
          style={{ accentColor: METER.fill }}
        />
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Quick picks">
          {QUICK.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setProgress(value)}
              aria-pressed={progress === value}
              className={cn(
                "rounded-control border py-2 text-sm font-medium tabular-nums transition-colors",
                progress === value
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-line-strong bg-surface text-ink hover:bg-surface-muted",
              )}
            >
              {value}%
            </button>
          ))}
        </div>
        {errors.progress && <p className="text-xs text-danger">{errors.progress}</p>}
      </Section>

      <Section title="Deposit received" hint="Optional">
        <Input
          label="Amount"
          prefix="₹"
          inputMode="numeric"
          autoComplete="off"
          placeholder="5000"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          error={errors.depositAmount ?? deposit.error}
          hint={deposit.value ? formatRupees(deposit.value) : "Leave it empty if no money was taken this time."}
        />

        {deposit.value !== null && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink" id="paid-by">
              Paid by *
            </p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="paid-by">
              {METHODS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMethod(option)}
                  aria-pressed={method === option}
                  className={cn(
                    "rounded-control border px-3 py-2.5 text-sm font-medium transition-colors",
                    method === option
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-line-strong bg-surface text-ink hover:bg-surface-muted",
                  )}
                >
                  {PAYMENT_LABEL[option]}
                </button>
              ))}
            </div>
            {errors.paymentMethod && <p className="mt-1.5 text-xs text-danger">{errors.paymentMethod}</p>}
          </div>
        )}

        {deposit.value !== null && method && (
          <ReceiptField
            method={method}
            value={receiptUrl}
            onChange={setReceiptUrl}
            onBusyChange={setReceiptBusy}
            error={errors.receiptUrl}
          />
        )}
      </Section>

      <Textarea
        label="Note"
        rows={3}
        maxLength={2000}
        placeholder="What was done, what is left…"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={errors.note}
      />

      {progress === 100 && (
        <label className="flex cursor-pointer items-start gap-3 rounded-card border border-success/30 bg-success-soft p-4">
          <input
            type="checkbox"
            checked={close}
            onChange={(event) => setClose(event.target.checked)}
            className="mt-0.5 size-5 shrink-0"
          />
          <span className="text-sm">
            <span className="font-medium text-ink">Work finished: close this lead</span>
            <span className="mt-0.5 block text-xs text-ink-muted">
              The status becomes Closed. Leave it unticked if something is still to be handed over.
              {balanceAfter !== null && balanceAfter > 0 && (
                <span className="mt-1 block font-medium text-warning">
                  {formatRupees(balanceAfter)} of the price is still to be collected.
                </span>
              )}
            </span>
          </span>
        </label>
      )}

      {formError && (
        <div role="alert" className="rounded-card border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy} disabled={receiptBusy || unchanged}>
          {closing ? "Save and close lead" : "Save work update"}
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
        {receiptBusy ? (
          <span className="text-sm text-ink-muted">Waiting for the receipt to upload…</span>
        ) : (
          unchanged && <span className="text-sm text-ink-muted">Change the work done or add a deposit to save.</span>
        )}
      </div>
    </form>
  );
}

const RECEIPT_HINT: Record<PaymentMethod, string> = {
  upi: "A screenshot of the UPI payment, or a PDF.",
  card: "A photo of the card machine slip.",
  cash: "A photo of the receipt you gave, if any.",
};

function ReceiptField({
  method,
  value,
  onChange,
  onBusyChange,
  error,
}: {
  method: PaymentMethod;
  value: string | null;
  onChange: (url: string | null) => void;
  onBusyChange: (busy: boolean) => void;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const required = method !== "cash";

  async function pick(files: FileList | null) {
    const file = files?.[0];
    // Cleared at once, so picking the same file again still fires a change.
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;

    setUploadError(null);
    setProgress(0);
    onBusyChange(true);
    try {
      const url = await uploadFile(file, "receipt", setProgress);
      onChange(url);
      setName(file.name || "Receipt");
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : "Upload failed.");
    } finally {
      setProgress(null);
      onBusyChange(false);
    }
  }

  const message = uploadError ?? error;

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-ink">
        {required ? `${PAYMENT_LABEL[method]} receipt *` : "Receipt"}
        {!required && <span className="ml-2 text-xs font-normal text-ink-subtle">Optional</span>}
      </p>

      {value ? (
        <div className="flex items-center gap-3 rounded-control border border-line p-2">
          <DocumentThumb url={value} />
          <a
            href={fileHref(value)}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-sm text-brand-700 underline underline-offset-2"
          >
            {name ?? "Receipt"}
          </a>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Remove the receipt"
          >
            ✕
          </button>
        </div>
      ) : progress !== null ? (
        <div className="rounded-control border border-dashed border-line-strong bg-surface-muted p-3" role="status">
          <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
            <span className="block h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
          <span className="mt-1 block text-xs text-ink-muted">Uploading {Math.round(progress * 100)}%</span>
        </div>
      ) : (
        <Button type="button" variant="secondary" fullWidth onClick={() => inputRef.current?.click()}>
          <span aria-hidden>🧾</span> Upload receipt
        </Button>
      )}

      <p className={cn("mt-1.5 text-xs", message ? "text-danger" : "text-ink-muted")}>
        {message ?? RECEIPT_HINT[method]}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => void pick(event.target.files)}
      />
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    // min-w-0: a fieldset otherwise never shrinks below its content, so a long file name widens the page.
    <fieldset className="min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
      <legend className="px-1 text-sm font-semibold text-ink">
        {title}
        {hint && <span className="ml-2 text-xs font-normal text-ink-subtle">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}
