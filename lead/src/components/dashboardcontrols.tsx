"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RANGE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils/classnames";
import { RANGE_KEYS, type RangeKey } from "@/types/lead";

const DEFAULT_RANGE: RangeKey = "30";

/**
 * One filter row above everything it scopes: the date range first, then (for
 * lead admins) the agent. While the next numbers load, the current ones stay
 * on screen, dimmed, instead of flashing to a skeleton.
 */
export function DashboardControls({
  range,
  agentId,
  agents,
  children,
}: {
  range: RangeKey;
  agentId: string | null;
  agents: { id: string; name: string }[] | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(next: { range?: RangeKey; agentId?: string | null }) {
    const params = new URLSearchParams();
    const nextRange = next.range ?? range;
    const nextAgent = next.agentId === undefined ? agentId : next.agentId;
    if (nextRange !== DEFAULT_RANGE) params.set("range", nextRange);
    if (nextAgent) params.set("agentId", nextAgent);
    const query = params.toString();
    startTransition(() => router.push(query ? `/?${query}` : "/", { scroll: false }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Dashboard filters">
        <div className="inline-flex rounded-full border border-line bg-surface p-1 shadow-card" role="group" aria-label="Date range">
          {RANGE_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === range}
              onClick={() => apply({ range: key })}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                key === range ? "bg-[linear-gradient(135deg,#df4934,#a92517)] text-ink-inverse shadow-sm" : "text-ink-muted hover:bg-surface-muted hover:text-ink",
              )}
            >
              {RANGE_LABEL[key]}
            </button>
          ))}
        </div>

        {agents && agents.length > 0 && (
          <select
            aria-label="Agent"
            value={agentId ?? ""}
            onChange={(event) => apply({ agentId: event.target.value || null })}
            className="h-10 rounded-full border border-line-strong bg-surface px-4 text-sm text-ink"
          >
            <option value="">All agents</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        )}

        <span aria-live="polite" className="text-xs text-ink-muted">
          {pending ? "Updating…" : ""}
        </span>
      </div>

      <div aria-busy={pending} className={cn("space-y-4 transition-opacity", pending && "opacity-60")}>
        {children}
      </div>
    </div>
  );
}
