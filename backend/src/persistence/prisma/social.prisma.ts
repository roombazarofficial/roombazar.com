import { Injectable } from "@nestjs/common";
import type {
  BlogSocialShare as ShareRow,
  SocialAccount as AccountRow,
} from "@prisma/client";
import type { BlogSocialShare, MetaAccount, SocialPlatform } from "src/domain/social.entity";
import type { SocialRepository } from "src/persistence/ports/social.repository";
import { PrismaService } from "./prisma.service";
import { isValidObjectId } from "./mappers";

const META = "meta";

@Injectable()
export class PrismaSocialRepository implements SocialRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findMetaAccount(): Promise<MetaAccount | null> {
    const row = await this.prisma.socialAccount.findUnique({ where: { provider: META } });
    return row ? toAccount(row) : null;
  }

  async saveMetaAccount(account: Omit<MetaAccount, "connectedAt">): Promise<MetaAccount> {
    const data = { ...account, connectedAt: new Date() };
    const row = await this.prisma.socialAccount.upsert({
      where: { provider: META },
      create: { provider: META, ...data },
      update: data,
    });
    return toAccount(row);
  }

  async deleteMetaAccount(): Promise<void> {
    await this.prisma.socialAccount.deleteMany({ where: { provider: META } });
  }

  async listBlogShares(): Promise<BlogSocialShare[]> {
    const rows = await this.prisma.blogSocialShare.findMany({ orderBy: { sharedAt: "desc" } });
    return rows.map(toShare);
  }

  async listBlogSharesForPost(postId: string): Promise<BlogSocialShare[]> {
    if (!isValidObjectId(postId)) return [];
    const rows = await this.prisma.blogSocialShare.findMany({ where: { postId } });
    return rows.map(toShare);
  }

  async recordBlogShare(share: {
    postId: string;
    platform: SocialPlatform;
    externalId: string;
    url: string | null;
  }): Promise<BlogSocialShare> {
    const row = await this.prisma.blogSocialShare.upsert({
      where: { postId_platform: { postId: share.postId, platform: share.platform } },
      create: share,
      update: { externalId: share.externalId, url: share.url, sharedAt: new Date() },
    });
    return toShare(row);
  }
}

function toAccount(row: AccountRow): MetaAccount {
  return {
    pageId: row.pageId,
    pageName: row.pageName,
    pageAccessTokenSealed: row.pageAccessTokenSealed,
    instagramUserId: row.instagramUserId,
    instagramUsername: row.instagramUsername,
    connectedById: row.connectedById,
    connectedAt: row.connectedAt.toISOString(),
  };
}

function toShare(row: ShareRow): BlogSocialShare {
  return {
    postId: row.postId,
    platform: row.platform as SocialPlatform,
    externalId: row.externalId,
    url: row.url,
    sharedAt: row.sharedAt.toISOString(),
  };
}
