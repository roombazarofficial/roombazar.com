import { createHmac } from "node:crypto";

/*
  A thin client for the parts of the Meta Graph API the admin console uses:
  Facebook Login, the managed pages, posting to a Page, and the Instagram
  content publishing flow. Every call carries appsecret_proof, so a leaked
  token is useless without the app secret.
*/

/** What the login asks for when no Facebook Login for Business configuration is set. */
export const META_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "business_management",
  "instagram_basic",
  "instagram_content_publish",
];

export class MetaGraphError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

export interface MetaPage {
  id: string;
  name: string;
  accessToken: string;
  instagram: { id: string; username: string | null } | null;
}

type Fetch = typeof fetch;

export class MetaGraph {
  private readonly graph: string;

  constructor(
    private readonly options: { appId: string; appSecret: string; version: string },
    private readonly fetchImpl: Fetch = fetch,
  ) {
    this.graph = `https://graph.facebook.com/${options.version}`;
  }

  loginUrl(redirectUri: string, state: string, configId?: string): string {
    const params = new URLSearchParams({
      client_id: this.options.appId,
      redirect_uri: redirectUri,
      state,
      response_type: "code",
    });
    if (configId) params.set("config_id", configId);
    else params.set("scope", META_SCOPES.join(","));
    return `https://www.facebook.com/${this.options.version}/dialog/oauth?${params}`;
  }

  /** Exchanges the login code for a long-lived (about 60 day) user token. */
  async userTokenFromCode(code: string, redirectUri: string): Promise<string> {
    const short = await this.call<{ access_token: string }>("GET", "/oauth/access_token", {
      client_id: this.options.appId,
      client_secret: this.options.appSecret,
      redirect_uri: redirectUri,
      code,
    });
    const long = await this.call<{ access_token: string }>("GET", "/oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: this.options.appId,
      client_secret: this.options.appSecret,
      fb_exchange_token: short.access_token,
    });
    return long.access_token;
  }

  /**
   * Pages the user manages. Page tokens fetched with a long-lived user token
   * do not expire, so the connection keeps working without logging in again.
   */
  async pages(userToken: string): Promise<MetaPage[]> {
    const fields = "id,name,access_token,instagram_business_account{id,username}";
    const direct = await this.pageList("/me/accounts", fields, userToken);
    if (direct.length > 0) return direct;

    // Pages owned by a business portfolio are not always listed under
    // /me/accounts; look them up through the businesses the user belongs to.
    const businesses = await this.call<{ data: { id: string }[] }>("GET", "/me/businesses", {
      fields: "id",
      limit: "50",
      ...this.auth(userToken),
    }).catch(() => ({ data: [] }));

    const found = new Map<string, MetaPage>();
    for (const business of businesses.data) {
      for (const edge of ["owned_pages", "client_pages"]) {
        const pages = await this.pageList(`/${business.id}/${edge}`, fields, userToken).catch(() => []);
        for (const page of pages) found.set(page.id, page);
      }
    }
    return [...found.values()];
  }

  /** Who logged in and which permissions they granted, to explain a failed connection. */
  async describeLogin(userToken: string): Promise<{ name: string | null; granted: string[] }> {
    const [me, permissions] = await Promise.all([
      this.call<{ name?: string }>("GET", "/me", { fields: "name", ...this.auth(userToken) }).catch(
        () => ({ name: undefined }),
      ),
      this.call<{ data: { permission: string; status: string }[] }>("GET", "/me/permissions", {
        ...this.auth(userToken),
      }).catch(() => ({ data: [] })),
    ]);
    return {
      name: me.name ?? null,
      granted: permissions.data.filter((p) => p.status === "granted").map((p) => p.permission),
    };
  }

  private async pageList(path: string, fields: string, userToken: string): Promise<MetaPage[]> {
    const result = await this.call<{
      data: {
        id: string;
        name: string;
        access_token?: string;
        instagram_business_account?: { id: string; username?: string };
      }[];
    }>("GET", path, { fields, limit: "100", ...this.auth(userToken) });

    return result.data
      .filter((page) => page.access_token)
      .map((page) => ({
        id: page.id,
        name: page.name,
        accessToken: page.access_token!,
        instagram: page.instagram_business_account
          ? {
              id: page.instagram_business_account.id,
              username: page.instagram_business_account.username ?? null,
            }
          : null,
      }));
  }

  /** Posts a link to the Page's feed; Facebook builds the preview from the article's Open Graph tags. */
  async postLinkToPage(
    pageId: string,
    pageToken: string,
    post: { message: string; link: string },
  ): Promise<{ id: string; url: string | null }> {
    const created = await this.call<{ id: string }>("POST", `/${pageId}/feed`, {
      message: post.message,
      link: post.link,
      ...this.auth(pageToken),
    });
    const url = await this.call<{ permalink_url?: string }>("GET", `/${created.id}`, {
      fields: "permalink_url",
      ...this.auth(pageToken),
    })
      .then((result) => result.permalink_url ?? null)
      .catch(() => null);
    return { id: created.id, url };
  }

  /** Instagram's two-step publish: create a media container, wait until it is ready, publish it. */
  async publishInstagramImage(
    instagramUserId: string,
    pageToken: string,
    post: { imageUrl: string; caption: string },
    wait: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
  ): Promise<{ id: string; url: string | null }> {
    const container = await this.call<{ id: string }>("POST", `/${instagramUserId}/media`, {
      image_url: post.imageUrl,
      caption: post.caption,
      ...this.auth(pageToken),
    });

    for (let attempt = 0; ; attempt++) {
      const { status_code: status } = await this.call<{ status_code?: string }>(
        "GET",
        `/${container.id}`,
        { fields: "status_code", ...this.auth(pageToken) },
      );
      if (!status || status === "FINISHED") break;
      if (status === "ERROR" || status === "EXPIRED") {
        throw new MetaGraphError(
          "Instagram could not process the cover image. Use a JPEG or PNG cover from the image uploader.",
        );
      }
      if (attempt >= 10) {
        throw new MetaGraphError("Instagram is still processing the image. Try again in a minute.");
      }
      await wait(1500);
    }

    const published = await this.call<{ id: string }>("POST", `/${instagramUserId}/media_publish`, {
      creation_id: container.id,
      ...this.auth(pageToken),
    });
    const url = await this.call<{ permalink?: string }>("GET", `/${published.id}`, {
      fields: "permalink",
      ...this.auth(pageToken),
    })
      .then((result) => result.permalink ?? null)
      .catch(() => null);
    return { id: published.id, url };
  }

  private auth(token: string): Record<string, string> {
    return {
      access_token: token,
      appsecret_proof: createHmac("sha256", this.options.appSecret).update(token).digest("hex"),
    };
  }

  private async call<T>(method: "GET" | "POST", path: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams(params);
    const response =
      method === "GET"
        ? await this.fetchImpl(`${this.graph}${path}?${query}`, {
            signal: AbortSignal.timeout(20_000),
          })
        : await this.fetchImpl(`${this.graph}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: query,
            signal: AbortSignal.timeout(20_000),
          });

    const json = (await response.json().catch(() => null)) as
      | (T & { error?: { message?: string; code?: number; error_user_msg?: string } })
      | null;

    if (!response.ok || !json || json.error) {
      const error = json?.error;
      throw new MetaGraphError(
        error?.error_user_msg ?? error?.message ?? `Meta returned HTTP ${response.status}`,
        error?.code,
      );
    }
    return json;
  }
}
