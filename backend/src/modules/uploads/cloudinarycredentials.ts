import type { ConfigService } from "@nestjs/config";

export interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

/**
 * Cloudinary credentials from CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET, or from
 * a single CLOUDINARY_URL. Null when neither is set, so callers can explain
 * the missing configuration instead of failing on an undefined secret.
 */
export function readCloudinaryCredentials(
  config: ConfigService,
): CloudinaryCredentials | null {
  const cloudName = config.get<string>("CLOUDINARY_CLOUD_NAME")?.trim();
  const apiKey = config.get<string>("CLOUDINARY_API_KEY")?.trim();
  const apiSecret = config.get<string>("CLOUDINARY_API_SECRET")?.trim();

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }

  const rawUrl = config.get<string>("CLOUDINARY_URL")?.trim();
  if (!rawUrl) return null;

  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "cloudinary:" || !url.username || !url.password || !url.hostname) {
      return null;
    }

    return {
      cloudName: decodeURIComponent(url.hostname),
      apiKey: decodeURIComponent(url.username),
      apiSecret: decodeURIComponent(url.password),
    };
  } catch {
    return null;
  }
}
