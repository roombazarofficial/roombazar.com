import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { SignedInUser } from "@/types/lead";

/**
 * Server-side API client. Server components have no cookie jar, so the
 * visitor's cookies are read off the request and forwarded by hand.
 */
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function cookieHeader(): Promise<string> {
  const store = await cookies();
  return store
    .getAll()
    .map((entry) => `${entry.name}=${entry.value}`)
    .join("; ");
}

/** GET that sends an expired session to sign-in and a missing record to 404. */
export async function serverGet<T>(path: string): Promise<T> {
  const response = await fetch(`${base}/api${path}`, {
    headers: { cookie: await cookieHeader() },
    cache: "no-store",
  });

  if (response.status === 401) redirect("/login");
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`API ${path} failed (${response.status})`);

  return (await response.json()) as T;
}

/** Deduplicated per request: the layout and the page both ask. */
export const currentUser = cache(async (): Promise<SignedInUser | null> => {
  try {
    const response = await fetch(`${base}/api/users/me`, {
      headers: { cookie: await cookieHeader() },
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as SignedInUser | null;
  } catch {
    return null;
  }
});
