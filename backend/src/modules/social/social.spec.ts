import {
  facebookMessage,
  hashtags,
  instagramCaption,
  instagramImageUrl,
} from "./blogsocialpost";
import { MetaGraph, MetaGraphError, type MetaPage } from "./metagraph";
import { pickPage } from "./social.service";
import { openToken, sealToken, signState, verifyState } from "./socialcrypto";

const secret = "test-app-secret";

describe("token sealing", () => {
  it("round-trips and refuses another secret or a tampered token", () => {
    const sealed = sealToken("EAAB-page-token", secret);
    expect(sealed).not.toContain("EAAB");
    expect(openToken(sealed, secret)).toBe("EAAB-page-token");
    expect(openToken(sealed, "other-secret")).toBeNull();
    expect(openToken(sealed.slice(0, -2) + "xx", secret)).toBeNull();
    expect(openToken("garbage", secret)).toBeNull();
  });
});

describe("OAuth state", () => {
  const now = 1_800_000_000_000;

  it("verifies its own signature until it expires", () => {
    const token = signState({ uid: "u1", returnTo: "https://admin.example/blog" }, secret, now);
    expect(verifyState(token, secret, now + 1000)).toMatchObject({ uid: "u1" });
    expect(verifyState(token, secret, now + 11 * 60 * 1000)).toBeNull();
    expect(verifyState(token, "other-secret", now)).toBeNull();
  });

  it("rejects a payload that was changed", () => {
    const token = signState({ uid: "u1", returnTo: "https://admin.example/blog" }, secret, now);
    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ uid: "attacker", returnTo: "https://evil.example", exp: now + 60_000, nonce: "x" }),
    ).toString("base64url");
    expect(verifyState(`${forged}.${signature}`, secret, now)).toBeNull();
  });
});

describe("post wording", () => {
  const post = {
    title: "11-Month Rent Agreement",
    excerpt: "What to check before you sign.",
    tags: ["rent agreement", "tenant tips", "Tenant Tips"],
  };
  const url = "https://www.roombazar.com/blog/11-month-rent-agreement";

  it("pads Cloudinary covers to a square JPEG and leaves other hosts alone", () => {
    expect(
      instagramImageUrl("https://res.cloudinary.com/demo/image/upload/v1/roombazar/a.png"),
    ).toBe("https://res.cloudinary.com/demo/image/upload/c_pad,b_auto,w_1080,h_1080,f_jpg,q_auto/v1/roombazar/a.png");
    expect(instagramImageUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
  });

  it("turns tags into unique hashtags, brand first", () => {
    expect(hashtags(post.tags)).toEqual(["#roombazar", "#rentagreement", "#tenanttips"]);
  });

  it("puts the link in the Facebook message and a readable one in the caption", () => {
    expect(facebookMessage(post, url)).toContain(url);
    const caption = instagramCaption(post, url);
    expect(caption).toContain("roombazar.com/blog/11-month-rent-agreement");
    expect(caption).not.toContain("https://");
    expect(caption).toContain("#rentagreement");
  });
});

describe("pickPage", () => {
  const plain: MetaPage = { id: "1", name: "Other", accessToken: "a", instagram: null };
  const withIg: MetaPage = { id: "2", name: "RoomBazar", accessToken: "b", instagram: { id: "ig", username: "roombazar" } };

  it("prefers the configured page, then the only page, then one with Instagram", () => {
    expect(pickPage([plain, withIg], "1")).toBe(plain);
    expect(pickPage([plain, withIg], "9")).toBeNull();
    expect(pickPage([plain], null)).toBe(plain);
    expect(pickPage([plain, withIg], null)).toBe(withIg);
    expect(pickPage([], null)).toBeNull();
  });
});

describe("MetaGraph.publishInstagramImage", () => {
  const reply = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

  it("creates a container, waits for it, then publishes", async () => {
    const calls: string[] = [];
    const statuses = ["IN_PROGRESS", "FINISHED"];
    const fake = jest.fn((input: string | URL | Request) => {
      const url = String(input);
      calls.push(url.replace(/\?.*$/, ""));
      if (url.endsWith("/ig/media")) return reply({ id: "container" });
      if (url.includes("/container?")) return reply({ status_code: statuses.shift() });
      if (url.endsWith("/ig/media_publish")) return reply({ id: "media" });
      if (url.includes("/media?")) return reply({ permalink: "https://instagram.com/p/x" });
      return reply({ error: { message: "unexpected" } }, 400);
    });

    const graph = new MetaGraph({ appId: "app", appSecret: secret, version: "v23.0" }, fake as typeof fetch);
    const result = await graph.publishInstagramImage(
      "ig",
      "token",
      { imageUrl: "https://img/a.jpg", caption: "hi" },
      async () => {},
    );

    expect(result).toEqual({ id: "media", url: "https://instagram.com/p/x" });
    expect(calls.filter((c) => c.endsWith("/container"))).toHaveLength(2);
  });

  it("falls back to business-owned pages when /me/accounts is empty", async () => {
    const fake = jest.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/me/accounts?")) return reply({ data: [] });
      if (url.includes("/me/businesses?")) return reply({ data: [{ id: "biz" }] });
      if (url.includes("/biz/owned_pages?"))
        return reply({
          data: [
            { id: "p1", name: "Room Bazar", access_token: "pt", instagram_business_account: { id: "ig1", username: "roombazar_" } },
            { id: "p2", name: "No token" },
          ],
        });
      if (url.includes("/biz/client_pages?")) return reply({ data: [] });
      return reply({ error: { message: "unexpected" } }, 400);
    });
    const graph = new MetaGraph({ appId: "app", appSecret: secret, version: "v23.0" }, fake as typeof fetch);
    expect(await graph.pages("user-token")).toEqual([
      { id: "p1", name: "Room Bazar", accessToken: "pt", instagram: { id: "ig1", username: "roombazar_" } },
    ]);
  });

  it("surfaces Meta's error message", async () => {
    const fake = jest.fn(() =>
      reply({ error: { message: "Invalid OAuth access token", code: 190 } }, 400),
    );
    const graph = new MetaGraph({ appId: "app", appSecret: secret, version: "v23.0" }, fake as typeof fetch);
    await expect(
      graph.postLinkToPage("page", "bad", { message: "m", link: "https://x" }),
    ).rejects.toEqual(new MetaGraphError("Invalid OAuth access token", 190));
  });
});
