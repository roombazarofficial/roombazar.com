import Image from "next/image";

export function Brand() {
  return (
    <span className="flex items-center gap-2">
      <Image src="/logo/rb-logo.png" alt="" width={32} height={32} className="size-8 rounded-full" priority />
      <span className="text-base font-bold tracking-tight text-ink">
        Room<span className="text-brand-600">Bazar</span>{" "}
        <span className="text-2xs font-medium uppercase tracking-[0.16em] text-ink-subtle">Leads</span>
      </span>
    </span>
  );
}
