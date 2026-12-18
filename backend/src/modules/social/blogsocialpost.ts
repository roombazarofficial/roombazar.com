import type { BlogPost } from "src/domain/blog.entity";

/*
  Builds what goes out to Facebook and Instagram for a blog post. Pure, so the
  wording can be tested without calling Meta.
*/

const IG_CAPTION_LIMIT = 2200;
const IG_HASHTAG_LIMIT = 30;

/**
 * Instagram only accepts JPEGs with an aspect ratio between 4:5 and 1.91:1.
 * For Cloudinary images, ask for a 1080×1080 JPEG padded (never cropped) onto
 * a matching background, so any cover fits without losing text at the edges.
 * Other hosts are passed through and Instagram decides.
 */
export function instagramImageUrl(coverUrl: string): string {
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/.exec(coverUrl);
  if (!match) return coverUrl;
  return `${match[1]}c_pad,b_auto,w_1080,h_1080,f_jpg,q_auto/${match[2]}`;
}

/** "rent agreement" → "#rentagreement". Drops tags with nothing usable left. */
export function hashtags(tags: string[]): string[] {
  const seen = new Set<string>();
  for (const tag of ["roombazar", ...tags]) {
    const clean = tag.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, "");
    if (clean) seen.add(`#${clean}`);
  }
  return [...seen].slice(0, IG_HASHTAG_LIMIT);
}

export function facebookMessage(post: Pick<BlogPost, "title" | "excerpt">, url: string): string {
  return `${post.title}\n\n${post.excerpt}\n\nRead the full guide: ${url}`;
}

/** Links in Instagram captions are not clickable, so the URL is spelled out without https://. */
export function instagramCaption(
  post: Pick<BlogPost, "title" | "excerpt" | "tags">,
  url: string,
): string {
  const readable = url.replace(/^https?:\/\/(www\.)?/, "");
  const tags = hashtags(post.tags).join(" ");
  const caption = `${post.title}\n\n${post.excerpt}\n\nRead the full guide: ${readable}\n\n${tags}`;
  return caption.length <= IG_CAPTION_LIMIT ? caption : caption.slice(0, IG_CAPTION_LIMIT);
}
