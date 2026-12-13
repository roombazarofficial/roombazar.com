import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-sm flex-col justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold text-ink">Not found</h1>
      <p className="text-sm text-ink-muted">This lead does not exist or is not assigned to you.</p>
      <Link href="/" className="text-sm font-medium text-brand-700 underline">Back to home</Link>
    </main>
  );
}
