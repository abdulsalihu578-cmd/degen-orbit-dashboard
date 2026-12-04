import { Panel } from "@/components/dashboard";
import { fmtUsd } from "@/lib/mock-data";
import type { TradeView } from "@/lib/smart-money";
import { cn } from "@/lib/utils";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

function ago(blockTime: number): string {
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - blockTime) / 60));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const fmtSol = (value: number) =>
  value >= 1 ? `${value.toFixed(2)} SOL` : `${value.toFixed(4)} SOL`;

export function TradeFeed({ trades }: { trades: TradeView[] }) {
  return (
    <Panel
      title="Detected buys & sells"
      action={<span className="text-[10px] font-bold text-muted-foreground">ON-CHAIN SWAPS</span>}
    >
      {trades.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
          No tracked-wallet swaps detected yet.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {trades.map((trade) => (
            <li
              key={`${trade.signature}:${trade.mint}:${trade.side}`}
              className="flex items-center gap-3 py-2.5"
            >
              <span
                className={cn(
                  "w-11 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-semibold",
                  trade.side === "BUY"
                    ? "bg-success/15 text-success"
                    : "bg-destructive/15 text-destructive",
                )}
              >
                {trade.side}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  <span className="font-medium">{trade.symbol ?? short(trade.mint)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {trade.label ?? short(trade.wallet)}
                  </span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {ago(trade.blockTime)} · {trade.signature.slice(0, 8)}…
                </p>
              </div>
              <div className="shrink-0 text-right font-mono">
                <p className="text-xs">{fmtSol(trade.solAmount)}</p>
                <p className="text-[10px] text-muted-foreground">
                  {trade.usdValue === null ? "USD est. n/a" : `≈ ${fmtUsd(trade.usdValue)}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
