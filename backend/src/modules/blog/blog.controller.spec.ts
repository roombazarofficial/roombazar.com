import { blogPostSchema } from "./blog.controller";
import { isLive, type BlogPost } from "src/domain/blog.entity";

const valid = {
  slug: "how-to-find-a-pg-in-greater-noida-west",
  title: "How to find a PG in Greater Noida West",
  excerpt: "A practical checklist for visiting and choosing a PG without paying a broker.",
  content: "word ".repeat(120),
  status: "draft" as const,
};

describe("blogPostSchema", () => {
  it("accepts a minimal draft and fills defaults", () => {
    const parsed = blogPostSchema.parse(valid);
    expect(parsed.tags).toEqual([]);
    expect(parsed.coverImageUrl).toBeNull();
    expect(parsed.publishedAt).toBeNull();
  });

  it("stamps publishedAt when publishing without a date", () => {
    const parsed = blogPostSchema.parse({ ...valid, status: "published" });
    expect(parsed.publishedAt).not.toBeNull();
  });

  it("keeps a future date so the post is scheduled", () => {
    const parsed = blogPostSchema.parse({
      ...valid,
      status: "published",
      publishedAt: "2099-01-01T09:00:00.000Z",
    });
    expect(parsed.publishedAt).toBe("2099-01-01T09:00:00.000Z");
  });

  it("rejects slugs with spaces or capitals after trimming", () => {
    expect(() => blogPostSchema.parse({ ...valid, slug: "bad slug" })).toThrow();
    expect(blogPostSchema.parse({ ...valid, slug: "Good-Slug" }).slug).toBe("good-slug");
  });

  it("rejects non-https cover images and treats an empty one as none", () => {
    expect(() =>
      blogPostSchema.parse({ ...valid, coverImageUrl: "http://example.com/a.jpg" }),
    ).toThrow();
    expect(blogPostSchema.parse({ ...valid, coverImageUrl: "" }).coverImageUrl).toBeNull();
  });

  it("dedupes and lowercases tags", () => {
    expect(blogPostSchema.parse({ ...valid, tags: ["PG", "pg", "Noida"] }).tags).toEqual([
      "pg",
      "noida",
    ]);
  });
});

describe("isLive", () => {
  const post = { status: "published", publishedAt: "2026-01-01T00:00:00.000Z" } as BlogPost;

  it("is live once published and the date has passed", () => {
    expect(isLive(post, new Date("2026-02-01"))).toBe(true);
  });

  it("is hidden while scheduled or a draft", () => {
    expect(isLive(post, new Date("2025-12-01"))).toBe(false);
    expect(isLive({ ...post, status: "draft" }, new Date("2026-02-01"))).toBe(false);
  });
});
