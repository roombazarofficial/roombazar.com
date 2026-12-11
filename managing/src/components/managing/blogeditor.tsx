"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/managing/markdown";
import { blogState } from "@/components/managing/bloglist";
import {
  createBlogPost,
  deleteBlogPost,
  getBlogPost,
  SuperAdminError,
  updateBlogPost,
  uploadBlogImage,
  type AdminBlogPost,
  type BlogPostInput,
  type BlogPostStatus,
} from "@/lib/api/superadmin";
import { cn } from "@/lib/utils/classnames";

const publicSite = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

interface FormState {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  coverImageAlt: string;
  tags: string;
  metaTitle: string;
  metaDescription: string;
  /** datetime-local value, in the browser's time zone. */
  scheduleAt: string;
}

const EMPTY: FormState = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  coverImageUrl: "",
  coverImageAlt: "",
  tags: "",
  metaTitle: "",
  metaDescription: "",
  scheduleAt: "",
};

const MARKDOWN_HELP = `## Heading   ### Sub-heading
**bold**   *italic*   [link text](/rooms)   [outside link](https://…)
- bullet item   1. numbered item   > tip box   --- divider
![image description](https://…)  ← or use "Insert image"`;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 90)
    .replace(/-+$/, "");
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function fromPost(post: AdminBlogPost): FormState {
  return {
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: post.content,
    coverImageUrl: post.coverImageUrl ?? "",
    coverImageAlt: post.coverImageAlt ?? "",
    tags: post.tags.join(", "),
    metaTitle: post.metaTitle ?? "",
    metaDescription: post.metaDescription ?? "",
    scheduleAt: post.status === "published" && !post.live ? toLocalInput(post.publishedAt) : "",
  };
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function BlogEditor({ id }: { id?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [post, setPost] = useState<AdminBlogPost | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!id) return;
    getBlogPost(id)
      .then((loaded) => {
        setPost(loaded);
        setForm(fromPost(loaded));
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load the article"),
      )
      .finally(() => setLoading(false));
  }, [id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function onTitle(value: string) {
    setForm((current) => ({
      ...current,
      title: value,
      slug: slugTouched ? current.slug : slugify(value),
    }));
  }

  async function onUpload(file: File, target: "cover" | "content") {
    setError(null);
    setBusy(target === "cover" ? "cover" : "image");
    try {
      const url = await uploadBlogImage(file);
      if (target === "cover") {
        set("coverImageUrl", url);
      } else {
        const area = contentRef.current;
        const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        const snippet = `\n\n![${alt}](${url})\n\n`;
        const at = area?.selectionStart ?? form.content.length;
        set("content", form.content.slice(0, at) + snippet + form.content.slice(at));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  }

  function buildInput(status: BlogPostStatus, publishedAt: string | null): BlogPostInput {
    return {
      slug: form.slug.trim(),
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      content: form.content,
      coverImageUrl: form.coverImageUrl.trim() || null,
      coverImageAlt: form.coverImageAlt.trim() || null,
      tags: form.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      metaTitle: form.metaTitle.trim() || null,
      metaDescription: form.metaDescription.trim() || null,
      status,
      publishedAt,
    };
  }

  async function save(action: "draft" | "publish" | "schedule" | "update" | "unpublish") {
    setError(null);
    setNotice(null);

    let status: BlogPostStatus;
    let publishedAt: string | null;

    switch (action) {
      case "draft":
      case "unpublish":
        status = "draft";
        publishedAt = post?.publishedAt ?? null;
        break;
      case "publish":
        status = "published";
        // Re-publishing a post that already went live keeps its original date.
        publishedAt = post?.live ? post.publishedAt : new Date().toISOString();
        break;
      case "schedule":
        if (!form.scheduleAt) {
          setError("Pick the date and time to publish.");
          return;
        }
        if (new Date(form.scheduleAt).getTime() <= Date.now()) {
          setError("The scheduled time must be in the future. Use Publish now instead.");
          return;
        }
        status = "published";
        publishedAt = new Date(form.scheduleAt).toISOString();
        break;
      case "update":
        status = "published";
        publishedAt = post?.publishedAt ?? new Date().toISOString();
        break;
    }

    if (action === "unpublish" && !window.confirm("Take this article off the site?")) return;

    setBusy(action);
    try {
      const input = buildInput(status, publishedAt);
      const saved = post ? await updateBlogPost(post.id, input) : await createBlogPost(input);
      setPost(saved);
      setForm(fromPost(saved));
      setSlugTouched(true);
      setNotice(
        saved.status === "draft"
          ? "Saved as draft."
          : saved.live
            ? "Published. It will appear on the site within about 10 minutes."
            : `Scheduled for ${new Date(saved.publishedAt ?? "").toLocaleString("en-IN")}.`,
      );
      if (!post) router.replace(`/blog/${saved.id}`);
    } catch (caught) {
      setError(
        caught instanceof SuperAdminError || caught instanceof Error
          ? caught.message
          : "Could not save",
      );
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!post || !window.confirm(`Delete "${post.title}" permanently?`)) return;
    setBusy("delete");
    try {
      await deleteBlogPost(post.id);
      router.replace("/blog");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete");
      setBusy(null);
    }
  }

  if (loading) return <p className="text-sm text-ink-muted">Loading…</p>;

  const words = wordCount(form.content);
  const seoTitle = form.metaTitle.trim() || form.title.trim();
  const seoDescription = form.metaDescription.trim() || form.excerpt.trim();
  const checks = [
    { ok: seoTitle.length >= 30 && seoTitle.length <= 65, text: `Search title 30–65 characters (now ${seoTitle.length})` },
    {
      ok: seoDescription.length >= 110 && seoDescription.length <= 165,
      text: `Search description 110–165 characters (now ${seoDescription.length})`,
    },
    { ok: words >= 600, text: `At least 600 words (now ${words})` },
    { ok: /^##\s/m.test(form.content), text: "Uses ## sub-headings" },
    {
      ok: /\]\(\/(rooms|room|post)/.test(form.content),
      text: "Links to a RoomBazar page, e.g. [rooms in Greater Noida West](/rooms/gautam-buddha-nagar/greater-noida-west)",
    },
    { ok: Boolean(form.coverImageUrl && form.coverImageAlt), text: "Cover image with a description" },
  ];

  const state = post ? blogState(post) : null;

  return (
    <div className="max-w-5xl">
      <Link href="/blog" className="text-sm text-ink-muted hover:text-ink">
        ← All articles
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-ink">
          {post ? "Edit article" : "Write an article"}
        </h1>
        {state && <Badge tone={state.tone}>{state.label}</Badge>}
        {post?.live && (
          <a
            href={`${publicSite}/blog/${post.slug}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-brand-700 underline underline-offset-4"
          >
            View on site
          </a>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => onTitle(e.target.value)}
            maxLength={140}
            placeholder="How to find a safe PG in Greater Noida West"
          />
          <Input
            label="URL"
            prefix="/blog/"
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""));
            }}
            hint={post?.live ? "Changing the URL of a live article breaks links to it. Avoid it." : "Lowercase words joined by hyphens."}
          />
          <Textarea
            label="Summary"
            value={form.excerpt}
            onChange={(e) => set("excerpt", e.target.value)}
            maxLength={300}
            showCount
            rows={3}
            hint="1–2 sentences. Shown on the blog page and in Google if no search description is set."
          />

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-control border border-line p-0.5">
                {(["write", "preview"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTab(value)}
                    className={cn(
                      "rounded-control px-3 py-1 text-sm capitalize",
                      tab === value ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <label className="cursor-pointer text-sm text-brand-700 underline underline-offset-4">
                {busy === "image" ? "Uploading…" : "Insert image"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={busy !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void onUpload(file, "content");
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {tab === "write" ? (
              <>
                <textarea
                  ref={contentRef}
                  aria-label="Article"
                  value={form.content}
                  onChange={(e) => set("content", e.target.value)}
                  rows={24}
                  className="w-full rounded-control border border-line-strong bg-surface p-3 font-mono text-sm leading-relaxed text-ink outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  placeholder="Write the article here…"
                />
                <pre className="mt-2 whitespace-pre-wrap rounded-control bg-surface-muted p-3 text-xs text-ink-muted">
                  {MARKDOWN_HELP}
                </pre>
              </>
            ) : (
              <div className="min-h-96 rounded-control border border-line bg-surface p-5">
                <h1 className="mb-6 text-3xl font-extrabold text-ink">{form.title || "Untitled"}</h1>
                <div className="blog-prose">
                  <Markdown source={form.content || "_Nothing written yet._"} />
                </div>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Publish</h2>
            <div className="mt-3 space-y-2">
              {!post || post.status === "draft" ? (
                <>
                  <Button fullWidth loading={busy === "publish"} disabled={busy !== null} onClick={() => save("publish")}>
                    Publish now
                  </Button>
                  <Button
                    fullWidth
                    variant="secondary"
                    loading={busy === "draft"}
                    disabled={busy !== null}
                    onClick={() => save("draft")}
                  >
                    Save draft
                  </Button>
                </>
              ) : (
                <>
                  <Button fullWidth loading={busy === "update"} disabled={busy !== null} onClick={() => save("update")}>
                    {post.live ? "Update article" : "Save (keep schedule)"}
                  </Button>
                  {!post.live && (
                    <Button fullWidth variant="secondary" loading={busy === "publish"} disabled={busy !== null} onClick={() => save("publish")}>
                      Publish now instead
                    </Button>
                  )}
                  <Button
                    fullWidth
                    variant="secondary"
                    loading={busy === "unpublish"}
                    disabled={busy !== null}
                    onClick={() => save("unpublish")}
                  >
                    Unpublish (back to draft)
                  </Button>
                </>
              )}
            </div>

            <div className="mt-4 border-t border-line pt-4">
              <Input
                label="Or schedule for"
                type="datetime-local"
                value={form.scheduleAt}
                onChange={(e) => set("scheduleAt", e.target.value)}
              />
              <Button
                className="mt-2"
                fullWidth
                variant="secondary"
                loading={busy === "schedule"}
                disabled={busy !== null}
                onClick={() => save("schedule")}
              >
                Schedule
              </Button>
              <p className="mt-2 text-xs text-ink-muted">
                Write several articles ahead and schedule one a day.
              </p>
            </div>

            {notice && <p className="mt-3 text-sm text-success">{notice}</p>}
            {error && <p className="mt-3 text-sm text-danger">{error}</p>}
          </section>

          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Cover image</h2>
            {form.coverImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.coverImageUrl} alt="" className="mt-3 aspect-[16/9] w-full rounded-control object-cover" />
            )}
            <label className="mt-3 inline-block cursor-pointer text-sm text-brand-700 underline underline-offset-4">
              {busy === "cover" ? "Uploading…" : form.coverImageUrl ? "Replace image" : "Upload image"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onUpload(file, "cover");
                  e.target.value = "";
                }}
              />
            </label>
            <div className="mt-3 space-y-3">
              <Input
                label="Or image URL"
                value={form.coverImageUrl}
                onChange={(e) => set("coverImageUrl", e.target.value)}
                placeholder="https://…"
              />
              <Input
                label="Image description (alt text)"
                value={form.coverImageAlt}
                onChange={(e) => set("coverImageAlt", e.target.value)}
                maxLength={160}
              />
            </div>
          </section>

          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Search (SEO)</h2>
            <div className="mt-3 space-y-3">
              <Input
                label="Tags"
                value={form.tags}
                onChange={(e) => set("tags", e.target.value)}
                hint="Comma separated, e.g. pg, greater noida west, tenant tips"
              />
              <Input
                label="Search title (optional)"
                value={form.metaTitle}
                onChange={(e) => set("metaTitle", e.target.value)}
                maxLength={70}
                hint={`${form.metaTitle.length}/70 · leave empty to use the title`}
              />
              <Textarea
                label="Search description (optional)"
                value={form.metaDescription}
                onChange={(e) => set("metaDescription", e.target.value)}
                maxLength={170}
                showCount
                rows={3}
              />
            </div>

            <div className="mt-4 rounded-control bg-surface-muted p-3">
              <p className="truncate text-sm text-[#1a0dab]">{seoTitle || "Title"}</p>
              <p className="truncate text-xs text-[#006621]">
                {publicSite.replace(/^https?:\/\//, "")}/blog/{form.slug}
              </p>
              <p className="line-clamp-2 text-xs text-ink-muted">{seoDescription || "Description"}</p>
            </div>

            <ul className="mt-4 space-y-1.5 text-xs">
              {checks.map((check) => (
                <li key={check.text} className={check.ok ? "text-success" : "text-ink-muted"}>
                  {check.ok ? "✓" : "○"} {check.text}
                </li>
              ))}
            </ul>
          </section>

          {post && (
            <Button fullWidth variant="danger" loading={busy === "delete"} disabled={busy !== null} onClick={remove}>
              Delete article
            </Button>
          )}
        </aside>
      </div>
    </div>
  );
}
