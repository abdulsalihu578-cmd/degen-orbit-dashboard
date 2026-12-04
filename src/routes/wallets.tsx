import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";

import { Panel } from "@/components/dashboard";
import { DataSourceBadge } from "@/components/data-source-badge";
import { CopyPerformance } from "@/components/smart-money/copy-performance";
import { OpportunityLog } from "@/components/smart-money/opportunity-log";
import { TradeFeed } from "@/components/smart-money/trade-feed";
import { TraderLeaderboard, TraderSummary } from "@/components/smart-money/trader-leaderboard";
import { WatchedWallets } from "@/components/smart-money/watched-wallets";
import {
  useAddSmartMoneyWallet,
  useRemoveSmartMoneyWallet,
  useSmartMoney,
} from "@/hooks/use-smart-money";
import { fmtUsd } from "@/lib/mock-data";

export const Route = createFileRoute("/wallets")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Smart Money — DEEJARH AI" },
      {
        name: "description",
        content:
          "Discover and rank Solana traders, investigate their buys independently and paper-trade only what passes DEEJARH's own risk checks.",
      },
      { property: "og:title", content: "Smart Money — DEEJARH AI" },
      {
        property: "og:description",
        content:
          "Discover and rank Solana traders, investigate their buys independently and paper-trade only what passes DEEJARH's own risk checks.",
      },
    ],
  }),
  component: SmartMoney,
});

function SmartMoney() {
  const { data, isLoading } = useSmartMoney();
  const addWallet = useAddSmartMoneyWallet();
  const removeWallet = useRemoveSmartMoneyWallet();

  const traders = data?.traders ?? [];
  const opportunities = data?.opportunities ?? [];
  const approved = opportunities.filter((row) => row.opened).length;
  const rejected = opportunities.filter((row) => row.action === "SKIP").length;

  const mutationError =
    (addWallet.error instanceof Error && addWallet.error.message) ||
    (removeWallet.error instanceof Error && removeWallet.error.message) ||
    null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight">Smart Money</h1>
          <p className="text-[11px] text-muted-foreground">
            Discovery → investigation → independent decision. Paper trading only.
          </p>
        </div>
        <DataSourceBadge
          source={data?.source ?? "DEMO"}
          updatedAt={data?.updatedAt}
          stale={false}
        />
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 p-2.5 text-[11px]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        <span>
          Live trading is <b>disabled</b>. A tracked trader's buy is never copied blindly — it must
          pass DEEJARH's own signal, safety, timing and risk gates first.
        </span>
      </div>

      {data?.reason && (
        <p className="rounded-xl border border-warning/30 bg-warning/10 p-2.5 text-[11px] text-warning">
          {data.reason}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Headline
          label="Watched"
          value={`${data?.watchlist.length ?? 0}/${data?.maxWallets ?? 5}`}
        />
        <Headline label="Approved" value={String(approved)} />
        <Headline label="Rejected" value={String(rejected)} />
        <Headline
          label="Paper equity"
          value={fmtUsd(data?.portfolio.totalEquity ?? data?.paperStartingCapital ?? 1000)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <WatchedWallets
          watchlist={data?.watchlist ?? []}
          maxWallets={data?.maxWallets ?? 5}
          providerConfigured={data?.provider.configured ?? false}
          adding={addWallet.isPending}
          removing={removeWallet.isPending}
          error={mutationError}
          onAdd={(address, label) => addWallet.mutate({ address, ...(label ? { label } : {}) })}
          onRemove={(address) => removeWallet.mutate({ address })}
        />

        <div className="space-y-4">
          <TraderLeaderboard traders={traders} />
          <div className="px-1">
            <TraderSummary traders={traders} />
          </div>
        </div>

        <TradeFeed trades={data?.trades ?? []} />

        <Panel title="How a buy is decided">
          <ol className="space-y-1.5 text-xs text-muted-foreground">
            {[
              "Trader must have a verified, ranked closed-trade history.",
              "Wallet must not look like wash trading or a cluster.",
              "Market snapshot must be fresh (≤ 60s).",
              "Mint/freeze authority revoked, liquidity and concentration pass.",
              "Entry must not be too late: lag ≤ 90s, drift ≤ 25%.",
              "DEEJARH's own signal must say PAPER_BUY_CANDIDATE.",
              "Risk engine must approve size, daily loss and exposure.",
              "No duplicate position and no post-exit cooldown.",
              "Estimated round-trip cost must stay inside budget.",
            ].map((line, index) => (
              <li key={line} className="flex gap-2">
                <span className="font-mono text-[10px] text-primary">{index + 1}.</span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[10px] text-muted-foreground">
            {isLoading
              ? "Loading snapshot…"
              : "Every rejection is recorded with the exact gate that failed."}
          </p>
        </Panel>
      </div>

      <OpportunityLog opportunities={opportunities} />

      <CopyPerformance
        performance={
          data?.performance ?? {
            trades: 0,
            wins: 0,
            losses: 0,
            winRate: null,
            netPnlUsd: 0,
            profitFactor: null,
            averageReturnPercent: null,
            medianReturnPercent: null,
            averageEntryDelayMs: null,
            averageEntryDriftPercent: null,
            copyFidelityPercent: null,
            fidelitySamples: 0,
            maxDrawdownUsd: 0,
            maxDrawdownPercent: 0,
            equityUsd: 1000,
            byTrader: [],
          }
        }
        portfolio={
          data?.portfolio ?? {
            cash: 1000,
            openPositions: 0,
            totalEquity: 1000,
            realizedPnL: 0,
            unrealizedPnL: 0,
            positions: [],
          }
        }
        credits={
          data?.credits ?? {
            used: 0,
            budget: 500000,
            remaining: 500000,
            monthlyEstimate: 0,
            breakdown: [],
          }
        }
        paperStartingCapital={data?.paperStartingCapital ?? 1000}
      />
    </div>
  );
}

function Headline({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-2.5">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="font-mono text-base font-semibold">{value}</p>
    </div>
  );
}
