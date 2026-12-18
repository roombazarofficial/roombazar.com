import type { BlogSocialShare, MetaAccount, SocialPlatform } from "src/domain/social.entity";

export const SOCIAL_REPOSITORY = Symbol("SOCIAL_REPOSITORY");

export interface SocialRepository {
  findMetaAccount(): Promise<MetaAccount | null>;
  /** Creates or replaces the single Meta connection. */
  saveMetaAccount(account: Omit<MetaAccount, "connectedAt">): Promise<MetaAccount>;
  deleteMetaAccount(): Promise<void>;

  listBlogShares(): Promise<BlogSocialShare[]>;
  listBlogSharesForPost(postId: string): Promise<BlogSocialShare[]>;
  recordBlogShare(share: {
    postId: string;
    platform: SocialPlatform;
    externalId: string;
    url: string | null;
  }): Promise<BlogSocialShare>;
}
