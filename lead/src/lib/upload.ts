import { api } from "@/lib/api/client";
import type { UploadPurpose, UploadSignature } from "@/types/lead";

/*
  Every file goes from the phone straight to Cloudinary, signed by our API for
  one purpose (a lead photo, a document, a payment receipt); only its URL is
  saved on the lead.

  Camera photos are shrunk in the browser first, because an agent on mobile
  data should not push 5 MB per shot. Documents and receipts keep more pixels
  so the small print stays readable. PDFs, and images the browser cannot
  decode (some HEIC files), are sent as they are.
*/
const SHRINK: Record<UploadPurpose, { maxEdge: number; quality: number }> = {
  photo: { maxEdge: 1600, quality: 0.82 },
  document: { maxEdge: 2400, quality: 0.85 },
  receipt: { maxEdge: 2000, quality: 0.85 },
};

/** Formats by MIME type, to explain a refusal before Cloudinary sends a vaguer one. */
const FORMAT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heic",
  "application/pdf": "pdf",
};

/** Uploads one file and resolves to its Cloudinary URL. */
export async function uploadFile(
  file: File,
  purpose: UploadPurpose,
  onProgress: (fraction: number) => void = () => {},
): Promise<string> {
  const prepared = await shrink(file, SHRINK[purpose]);
  const signature = await api.post<UploadSignature>("/restaurant-leads/uploads/signature", { purpose });

  const format = formatOf(prepared);
  if (format && !signature.allowedFormats.includes(format)) {
    throw new Error(`Use ${describeFormats(signature.allowedFormats)}.`);
  }
  if (prepared.size > signature.maxBytes) {
    throw new Error(`The file is over ${Math.round(signature.maxBytes / (1024 * 1024))} MB.`);
  }

  // Every signed field must match what the API signed, or Cloudinary refuses.
  const form = new FormData();
  form.append("file", prepared);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);
  form.append("public_id", signature.assetId);
  form.append("allowed_formats", signature.allowedFormats.join(","));
  form.append("invalidate", "true");

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", signature.uploadUrl, true);
    request.timeout = 5 * 60 * 1000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      try {
        const body = JSON.parse(request.responseText) as { secure_url?: string; error?: { message?: string } };
        if (request.status >= 200 && request.status < 300 && body.secure_url) resolve(body.secure_url);
        else reject(new Error(body.error?.message ?? "Upload was refused."));
      } catch {
        reject(new Error("Upload finished but the reply could not be read."));
      }
    };
    request.onerror = () => reject(new Error("Upload failed. Check your connection."));
    request.ontimeout = () => reject(new Error("Upload timed out."));
    request.send(form);
  });
}

function formatOf(file: File): string | null {
  const byType = FORMAT_BY_TYPE[file.type];
  if (byType) return byType;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1];
  return extension ? extension.toLowerCase() : null;
}

/** ["pdf", "jpg", "jpeg", "png"] → "a PDF, JPG or PNG file". */
function describeFormats(formats: string[]): string {
  const names = formats.filter((format) => format !== "jpeg").map((format) => format.toUpperCase());
  if (names.length < 2) return `a ${names[0] ?? "supported"} file`;
  return `a ${names.slice(0, -1).join(", ")} or ${names.at(-1)} file`;
}

async function shrink(file: File, { maxEdge, quality }: { maxEdge: number; quality: number }): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    // JPEG has no transparency: without a white ground, a PNG screenshot's clear parts turn black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
