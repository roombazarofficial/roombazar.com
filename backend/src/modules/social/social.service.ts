import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DomainError, NotFound, ValidationFailed } from "src/common/errors/domain.errors";
import { isLive } from "src/domain/blog.entity";
import type { BlogSocialShare, SocialPlatform } from "src/domain/social.entity";
import { BLOG_REPOSITORY, type BlogRepository } from "src/persistence/ports/blog.repository";
import { SOCIAL_REPOSITORY, type SocialRepository } from "src/persistence/ports/social.repository";
import {
  facebookMessage,
  instagramCaption,
  instagramImageUrl,
} from "./blogsocialpost";
import { MetaGraph, MetaGraphError, type MetaPage } from "./metagraph";
import { openToken, sealToken, signState, verifyState } from "./socialcrypto";

const DEFAULT_REDIRECT_URI = "https://api.roombazar.com/api/superadmin/social/meta/callback";

export type ShareOutcome =
  | { ok: true; url: string | null; alreadyShared: boolean }
  | { ok: false; error: string };

class NotConfigured extends DomainError {
  constructor() {
    super(
      "socialnotconfigured",
      "Facebook and Instagram posting is not set up on the server yet (META_APP_ID and META_APP_SECRET).",
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}

class NotConnected extends DomainError {
  constructor(message = "Connect the RoomBazar Facebook Page first.") {
    super("socialnotconnected", message, HttpStatus.CONFLICT);
  }
}

@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);
  /** Posts being shared right now, so a double click cannot post twice. */
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly config: ConfigService,
    @Inject(SOCIAL_REPOSITORY) private readonly social: SocialRepository,
    @Inject(BLOG_REPOSITORY) private readonly blog: BlogRepository,
  ) {}

  private get settings() {
    const appId = this.config.get<string>("META_APP_ID")?.trim();
    const appSecret = this.config.get<string>("META_APP_SECRET")?.trim();
    if (!appId || !appSecret) return null;
    return {
      appId,
      appSecret,
      version: this.config.get<string>("META_GRAPH_VERSION") ?? "v23.0",
      redirectUri: this.config.get<string>("META_REDIRECT_URI") ?? DEFAULT_REDIRECT_URI,
      pageId: this.config.get<string>("META_PAGE_ID")?.trim() || null,
      loginConfigId: this.config.get<string>("META_LOGIN_CONFIG_ID")?.trim() || undefined,
    };
  }

  private requireSettings() {
    const settings = this.settings;
    if (!settings) throw new NotConfigured();
    return { ...settings, graph: new MetaGraph(settings) };
  }

  private get siteUrl(): string {
    return (this.config.get<string>("PUBLIC_SITE_URL") ?? "https://www.roombazar.com").replace(/\/+$/, "");
  }

  async status() {
    const account = await this.social.findMetaAccount();
    return {
      configured: this.settings !== null,
      connected: account !== null,
      pageName: account?.pageName ?? null,
      instagramUsername: account?.instagramUsername ?? null,
      instagramLinked: Boolean(account?.instagramUserId),
      connectedAt: account?.connectedAt ?? null,
    };
  }

  /** The Facebook login URL. returnTo must be an admin console page (a CORS origin). */
  connectUrl(adminId: string, returnTo: string): string {
    const { appSecret, redirectUri, loginConfigId, graph } = this.requireSettings();
    if (!this.isAllowedReturn(returnTo)) {
      throw new ValidationFailed("returnTo must be a page of the admin console.");
    }
    return graph.loginUrl(redirectUri, signState({ uid: adminId, returnTo }, appSecret), loginConfigId);
  }

  /**
   * Finishes the Facebook login and stores the page connection. Returns where
   * to send the browser: back to the admin console with ?meta=connected or
   * ?meta=error&reason=…
   */
  async finishConnect(
    adminId: string,
    query: { code?: string; state?: string; error?: string; errorDescription?: string },
  ): Promise<string> {
    const { appSecret, redirectUri, pageId, graph } = this.requireSettings();
    const state = query.state ? verifyState(query.state, appSecret) : null;
    if (!state || state.uid !== adminId || !this.isAllowedReturn(state.returnTo)) {
      throw new ValidationFailed("This login link has expired. Start again from the admin console.");
    }

    const back = (params: Record<string, string>) => {
      const url = new URL(state.returnTo);
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
      return url.toString();
    };

    if (query.error || !query.code) {
      return back({ meta: "error", reason: query.errorDescription ?? "Facebook login was cancelled." });
    }

    try {
      const userToken = await graph.userTokenFromCode(query.code, redirectUri);
      const pages = await graph.pages(userToken);
      const page = pickPage(pages, pageId);
      if (!page) {
        const login = await graph.describeLogin(userToken);
        const who = login.name ? `Logged in as ${login.name}. ` : "";
        const granted = login.granted.length ? login.granted.join(", ") : "none";
        return back({
          meta: "error",
          reason:
            (pageId && pages.length
              ? `This Facebook account does not manage the page ${pageId}. `
              : "No Facebook Page came back from the login. ") +
            `${who}Permissions granted: ${granted}. Log in with a profile that is an admin of the RoomBazar page (not the page itself), and tick the page when Facebook asks.`,
        });
      }

      await this.social.saveMetaAccount({
        pageId: page.id,
        pageName: page.name,
        pageAccessTokenSealed: sealToken(page.accessToken, appSecret),
        instagramUserId: page.instagram?.id ?? null,
        instagramUsername: page.instagram?.username ?? null,
        connectedById: adminId,
      });
      return back({ meta: "connected" });
    } catch (error) {
      this.logger.warn(`Meta connect failed: ${describe(error)}`);
      return back({ meta: "error", reason: describe(error) });
    }
  }

  async disconnect(): Promise<void> {
    await this.social.deleteMetaAccount();
  }

  listShares(): Promise<BlogSocialShare[]> {
    return this.social.listBlogShares();
  }

  /**
   * Posts a live article to the Facebook Page and its Instagram account.
   * Platforms it was already shared to are skipped, so after a partial
   * failure the button can simply be pressed again.
   */
  async shareBlogPost(postId: string): Promise<Record<SocialPlatform, ShareOutcome>> {
    const { appSecret, graph } = this.requireSettings();
    const account = await this.social.findMetaAccount();
    if (!account) throw new NotConnected();

    const pageToken = openToken(account.pageAccessTokenSealed, appSecret);
    if (!pageToken) {
      throw new NotConnected("The saved Facebook connection can no longer be read. Connect again.");
    }

    const post = await this.blog.findById(postId);
    if (!post) throw new NotFound("Article");
    if (!isLive(post)) {
      throw new ValidationFailed("Only published, live articles can be shared.");
    }

    if (this.inFlight.has(post.id)) {
      throw new ValidationFailed("This article is already being shared. Wait a moment.");
    }
    this.inFlight.add(post.id);

    try {
      const done = new Map((await this.social.listBlogSharesForPost(post.id)).map((s) => [s.platform, s]));
      const url = `${this.siteUrl}/blog/${post.slug}`;

      const run = async (
        platform: SocialPlatform,
        publish: () => Promise<{ id: string; url: string | null }>,
      ): Promise<ShareOutcome> => {
        const previous = done.get(platform);
        if (previous) return { ok: true, url: previous.url, alreadyShared: true };
        try {
          const result = await publish();
          await this.social.recordBlogShare({
            postId: post.id,
            platform,
            externalId: result.id,
            url: result.url,
          });
          return { ok: true, url: result.url, alreadyShared: false };
        } catch (error) {
          this.logger.warn(`Sharing ${post.slug} to ${platform} failed: ${describe(error)}`);
          return { ok: false, error: describe(error) };
        }
      };

      const facebook = await run("facebook", () =>
        graph.postLinkToPage(account.pageId, pageToken, {
          message: facebookMessage(post, url),
          link: url,
        }),
      );

      const instagram: ShareOutcome = !account.instagramUserId
        ? {
            ok: false,
            error:
              "No Instagram account is linked to this Facebook Page. Link a professional Instagram account to the page, then connect again.",
          }
        : !post.coverImageUrl
          ? { ok: false, error: "Instagram needs a picture. Add a cover image to the article first." }
          : await run("instagram", () =>
              graph.publishInstagramImage(account.instagramUserId!, pageToken, {
                imageUrl: instagramImageUrl(post.coverImageUrl!),
                caption: instagramCaption(post, url),
              }),
            );

      return { facebook, instagram };
    } finally {
      this.inFlight.delete(post.id);
    }
  }

  private isAllowedReturn(returnTo: string): boolean {
    try {
      const origin = new URL(returnTo).origin;
      const allowed = this.config.get<string[]>("CORS_ORIGINS") ?? [];
      return allowed.includes(origin);
    } catch {
      return false;
    }
  }
}

/** The configured page, or else the only page, or else the first one with Instagram linked. */
export function pickPage(pages: MetaPage[], pageId: string | null): MetaPage | null {
  if (pageId) return pages.find((page) => page.id === pageId) ?? null;
  if (pages.length <= 1) return pages[0] ?? null;
  return pages.find((page) => page.instagram) ?? pages[0] ?? null;
}

function describe(error: unknown): string {
  if (error instanceof MetaGraphError) return error.message;
  if (error instanceof Error && error.name === "TimeoutError") return "Meta did not respond in time.";
  return error instanceof Error ? error.message : "Unknown error";
}
