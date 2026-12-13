import { LeadPhoto } from "@/components/leadphoto";
import { isPdf } from "@/lib/cloudinary";

/** A small preview: the picture itself, or a PDF tile. */
export function DocumentThumb({ url }: { url: string }) {
  if (isPdf(url)) {
    return (
      <span
        aria-hidden
        className="flex size-12 shrink-0 items-center justify-center rounded-control border border-line bg-danger-soft text-2xs font-bold tracking-wide text-danger"
      >
        PDF
      </span>
    );
  }
  return (
    <span className="relative size-12 shrink-0 overflow-hidden rounded-control border border-line bg-surface-sunken">
      <LeadPhoto src={url} alt="" sizes="48px" />
    </span>
  );
}
