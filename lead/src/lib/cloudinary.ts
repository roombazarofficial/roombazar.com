import type { ImageLoaderProps } from "next/image";

/*
  Lead photos live on Cloudinary, which resizes and re-encodes on the fly from
  the URL. Asking it for the size we draw (and f_auto for WebP/AVIF, which also
  turns an iPhone HEIC into something every browser shows) keeps a phone on
  mobile data from downloading a 4 MB original for a 64px thumbnail.
*/
const UPLOAD = "/image/upload/";

export function cloudinaryUrl(url: string, width: number): string {
  const at = url.indexOf(UPLOAD);
  if (at === -1) return url;
  const head = url.slice(0, at + UPLOAD.length);
  const tail = url.slice(at + UPLOAD.length);
  return `${head}f_auto,q_auto,c_limit,w_${Math.round(width)}/${tail}`;
}

/** next/image loader: lets <Image> build a srcset from Cloudinary transforms. */
export function cloudinaryLoader({ src, width }: ImageLoaderProps): string {
  return cloudinaryUrl(src, width);
}

/** True for a PDF, which is linked rather than drawn as a picture. */
export function isPdf(url: string): boolean {
  return /\.pdf$/i.test(url);
}

/**
 * Where a document or receipt opens: a PDF as it is; a picture through the
 * resizer, which also turns an iPhone HEIC into something every browser shows.
 */
export function fileHref(url: string): string {
  return isPdf(url) ? url : cloudinaryUrl(url, 2400);
}
