import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/loginform";

export const metadata = { title: "Sign in" };

/** One sign-in for both field agents and lead admins; the role decides what opens. */
export default function Page() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12">
      <Brand />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink">Sign in</h1>
      <p className="mt-1 text-sm text-ink-muted">
        For field agents and lead admins. Use the email and password you were given.
      </p>
      <Suspense fallback={null}>
        <div className="mt-8">
          <LoginForm />
        </div>
      </Suspense>
    </main>
  );
}
