/**
 * Listing photos are stored on Cloudinary at full upload size (often
 * 1-2 MB PNGs). Cloudinary can resize and re-encode on the fly when a
 * transformation segment is placed right after `/upload/`, so cards ask for
 * a small WebP/AVIF instead of the original. Non-Cloudinary URLs are returned
 * untouched.
 */
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/;

export function cloudinaryUrl(url: string, width: number): string {
  const match = CLOUDINARY_UPLOAD.exec(url);
  if (!match) return url;

  const [, base, rest = ""] = match;
  // Already transformed (e.g. "f_auto,q_auto/..."): leave it alone.
  if (/^[a-z]{1,3}_[^/]*\//.test(rest) && !/^v\d+\//.test(rest)) return url;

  return `${base}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

/** srcset with 1x/2x-ish widths for a photo shown at roughly `width` CSS px. */
export function cloudinarySrcSet(url: string, widths: number[]): string | undefined {
  if (!CLOUDINARY_UPLOAD.test(url)) return undefined;
  return widths.map((w) => `${cloudinaryUrl(url, w)} ${w}w`).join(", ");
}
