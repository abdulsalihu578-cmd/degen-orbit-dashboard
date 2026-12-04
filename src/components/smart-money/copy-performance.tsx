import { Panel } from "@/components/dashboard";
import { fmtUsd } from "@/lib/mock-data";
import type { CreditView, PerformanceView, SmartMoneySnapshot } from "@/lib/smart-money";
import { cn } from "@/lib/utils";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "success" | "danger";
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-2.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-0.5 font-mono text-sm font-semibold",
          tone === "success" && "text-success",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function CopyPerformance({
  performance,
  portfolio,
  credits,
  paperStartingCapital,
}: {
  performance: PerformanceView;
  portfolio: SmartMoneySnapshot["portfolio"];
  credits: CreditView;
  paperStartingCapital: number;
}) {
  const pnlTone =
    (performance.netPnlUsd ?? 0) > 0
      ? "success"
      : (performance.netPnlUsd ?? 0) < 0
        ? "danger"
        : undefined;

  return (
    <Panel
      title="Paper-trading performance"
      action={<span className="text-[10px] font-bold text-warning">PAPER ONLY</span>}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Equity" value={fmtUsd(portfolio.totalEquity)} />
        <Stat
          label="Net P&L"
          value={performance.netPnlUsd === null ? "—" : fmtUsd(performance.netPnlUsd)}
          tone={pnlTone}
        />
        <Stat label="Trades" value={String(performance.trades)} />
        <Stat
          label="Win rate"
          value={performance.winRate === null ? "—" : `${performance.winRate}%`}
        />
        <Stat
          label="Profit factor"
          value={performance.profitFactor === null ? "—" : String(performance.profitFactor)}
        />
        <Stat
          label="Max drawdown"
          value={
            performance.maxDrawdownPercent === null ? "—" : `${performance.maxDrawdownPercent}%`
          }
          tone={(performance.maxDrawdownPercent ?? 0) > 0 ? "danger" : undefined}
        />
        <Stat
          label="Entry drift"
          value={
            performance.averageEntryDriftPercent === null
              ? "—"
              : `${performance.averageEntryDriftPercent}%`
          }
        />
        <Stat
          label="Copy fidelity"
          value={
            performance.copyFidelityPercent === null ? "—" : `${performance.copyFidelityPercent}%`
          }
        />
      </div>

      <p className="mt-2 text-[10px] text-muted-foreground">
        Starting capital {fmtUsd(paperStartingCapital)} · drift and fidelity are measured against
        the tracked trader's own execution.{" "}
        {performance.fidelitySamples > 0
          ? `${performance.fidelitySamples} comparable trade(s).`
          : "No comparable trades yet."}
      </p>

      {portfolio.positions.length > 0 && (
        <>
          <p className="mt-3 mb-1.5 text-xs text-muted-foreground">Open paper positions</p>
          <ul className="divide-y divide-border">
            {portfolio.positions.map((position) => (
              <li key={position.token} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-mono text-xs">
                  {short(position.token)}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {position.sourceWallet ? `from ${short(position.sourceWallet)}` : "engine entry"}
                </span>
                <span className="font-mono text-xs">{fmtUsd(position.amountUSD)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-3 rounded-lg border border-border bg-muted/30 p-2.5">
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span className="font-semibold uppercase tracking-wide">Provider credits</span>
          <span className="font-mono">
            {credits.used.toLocaleString()} / {credits.budget.toLocaleString()}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-background">
          <div
            className="h-full bg-primary"
            style={{
              width: `${Math.min(100, credits.budget > 0 ? (credits.used / credits.budget) * 100 : 0)}%`,
            }}
          />
        </div>
        <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
          projected {credits.monthlyEstimate.toLocaleString()}/mo ·{" "}
          {credits.breakdown
            .map((row) => `${row.label} ${row.credits.toLocaleString()}`)
            .join(" · ")}
        </p>
      </div>
    </Panel>
  );
}
