export type SocialPlatform = "facebook" | "instagram";

export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = ["facebook", "instagram"];

/** The connected Facebook Page and its linked Instagram account. */
export interface MetaAccount {
  pageId: string;
  pageName: string;
  /** Encrypted page access token; only the social service can open it. */
  pageAccessTokenSealed: string;
  instagramUserId: string | null;
  instagramUsername: string | null;
  connectedById: string;
  connectedAt: string;
}

export interface BlogSocialShare {
  postId: string;
  platform: SocialPlatform;
  externalId: string;
  url: string | null;
  sharedAt: string;
}
