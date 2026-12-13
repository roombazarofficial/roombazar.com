"use client";

import Image from "next/image";
import { cloudinaryLoader } from "@/lib/cloudinary";

/**
 * A lead photo through Cloudinary's resizer. A client component because a
 * custom next/image loader is a function, and functions cannot cross from a
 * server component into a client one.
 */
export function LeadPhoto({
  src,
  alt,
  sizes,
  className,
  priority,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      loader={cloudinaryLoader}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={className ?? "object-cover"}
    />
  );
}
