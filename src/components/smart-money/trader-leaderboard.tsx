import { Panel } from "@/components/dashboard";
import type { TraderView } from "@/lib/smart-money";
import { cn } from "@/lib/utils";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

function gradeClass(grade: string | null): string {
  if (grade === "A") return "bg-success/15 text-success";
  if (grade === "B") return "bg-primary/15 text-primary";
  if (grade === "C") return "bg-warning/15 text-warning";
  return "bg-destructive/15 text-destructive";
}

export function TraderLeaderboard({ traders }: { traders: TraderView[] }) {
  return (
    <Panel
      title="Trader rankings"
      action={
        <span className="text-[10px] font-bold text-muted-foreground">VERIFIED HISTORY ONLY</span>
      }
    >
      {traders.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
          No wallets yet. Add one below, or wait for automatic discovery.
        </p>
      ) : (
        <ul className="space-y-2">
          {traders.map((trader, index) => (
            <li key={trader.address} className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent font-mono text-[11px] font-bold">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">
                      {trader.label ?? short(trader.address)}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold",
                        trader.status === "EVALUATED"
                          ? gradeClass(trader.grade)
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {trader.status === "EVALUATED" ? trader.grade : "INSUFFICIENT DATA"}
                    </span>
                    {trader.suspected && (
                      <span className="shrink-0 rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-bold text-destructive">
                        SUSPECTED
                      </span>
                    )}
                    {trader.source === "DISCOVERED" && (
                      <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        AUTO
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {short(trader.address)}
                  </p>

                  {trader.status === "EVALUATED" ? (
                    <div className="mt-2 grid grid-cols-4 gap-1 font-mono text-[11px]">
                      <Metric
                        label="Score"
                        value={trader.score === null ? "—" : String(Math.round(trader.score))}
                      />
                      <Metric label="Conf." value={`${Math.round(trader.confidence * 100)}%`} />
                      <Metric
                        label="Win"
                        value={
                          trader.metrics.winRate === null
                            ? "—"
                            : `${Math.round(trader.metrics.winRate)}%`
                        }
                      />
                      <Metric label="Trades" value={String(trader.metrics.trades)} />
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {trader.exclusions[0] ?? "Not enough verified closed trades."}
                    </p>
                  )}

                  {trader.status === "EVALUATED" && trader.metrics.trades > 0 && (
                    <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                      {trader.metrics.distinctMints} tokens · {trader.metrics.historyDays}d history
                      · median {trader.metrics.medianReturnPercent ?? "—"}% · max DD{" "}
                      {trader.metrics.maxDrawdownPercent ?? "—"}%
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-background/60 px-1.5 py-1">
      <p className="text-[9px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-[11px] font-semibold">{value}</p>
    </div>
  );
}

export function TraderSummary({ traders }: { traders: TraderView[] }) {
  const ranked = traders.filter((trader) => trader.status === "EVALUATED");
  const best = ranked[0];
  const suspected = traders.filter((trader) => trader.suspected).length;
  return (
    <p className="text-[11px] text-muted-foreground">
      {ranked.length} of {traders.length} wallets have verifiable history
      {best ? ` · best ${best.label ?? short(best.address)} at ${Math.round(best.score ?? 0)}` : ""}
      {suspected > 0 ? ` · ${suspected} suspected` : ""}
    </p>
  );
}
