import type { DataSource } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

function timeLabel(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? undefined
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// One clear indicator per panel: live DexScreener market data, or the sample feed.
export function DataSourceBadge({
  source,
  updatedAt,
  className,
}: {
  source: DataSource;
  updatedAt?: string | undefined;
  className?: string | undefined;
}) {
  const time = timeLabel(updatedAt);
  if (source === "LIVE") {
    return (
      <span
        title={time ? `Live DexScreener data · updated ${time}` : "Live DexScreener data"}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success",
          className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
        LIVE{time ? ` · ${time}` : ""}
      </span>
    );
  }
  return (
    <span
      title="Sample data — not a live market feed"
      className={cn(
        "rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning",
        className,
      )}
    >
      DEMO DATA
    </span>
  );
}
