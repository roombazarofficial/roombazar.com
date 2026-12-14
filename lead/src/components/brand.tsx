import Image from "next/image";
import { cn } from "@/lib/utils/classnames";

/** The logo and name. `inverse` is for the dark sidebar. */
export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <Image
        src="/logo/rb-logo.png"
        alt=""
        width={32}
        height={32}
        className={cn("size-8 rounded-full", inverse && "bg-white p-0.5")}
        priority
      />
      <span className={cn("text-base font-bold tracking-tight", inverse ? "text-white" : "text-ink")}>
        Room<span className={inverse ? "text-brand-400" : "text-brand-600"}>Bazar</span>{" "}
        <span
          className={cn(
            "text-2xs font-medium uppercase tracking-[0.16em]",
            inverse ? "text-white/50" : "text-ink-subtle",
          )}
        >
          Leads
        </span>
      </span>
    </span>
  );
}
