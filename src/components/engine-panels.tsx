import { useQuery } from "@tanstack/react-query";
import { PlugZap, ShieldOff } from "lucide-react";
import { Panel } from "@/components/dashboard";
import { engineQuery, isEngineConfigured, LIVE_TRADING_ENABLED } from "@/lib/engine-api";
import { useEngineFeed } from "@/hooks/use-market-data";
import { fmtUsd } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

export function DemoBadge() {
  return <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">DEMO DATA</span>;
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">{text}</p>;
}

const notConnected = "Trading engine not connected — nothing to show yet.";

// Server-side market feed status for the paper engine: freshness, how many
// tokens were processed, and why entries were blocked.
function MarketFeedStatus() {
  const feed = useEngineFeed();
  const data = feed.data;
  const state = data ? (data.stale ? "STALE" : "FRESH") : feed.isError ? "OFFLINE" : "LOADING";
  const unverified = data?.decisions.some((decision) => decision.reason === "UNVERIFIED_RISK") ?? false;
  return (
    <div className="mb-3 rounded-lg border border-border bg-muted/30 p-2.5 text-xs" aria-label="Paper engine market feed">
      <p className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">Paper engine feed</span>
        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", data?.stale ? "bg-warning/15 text-warning" : data ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")}>{state}</span>
      </p>
      {data && (
        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
          {data.source} · {data.freshness.ageMs === null ? "age unknown" : `${Math.round(data.freshness.ageMs / 1000)}s old`} · {data.processed} tokens · {data.opened} opened · {data.blocked} blocked
        </p>
      )}
      {data?.stale && <p className="mt-1 text-[10px] font-semibold text-warning">New paper entries blocked — data is stale or unavailable.</p>}
      {unverified && !data?.stale && <p className="mt-1 text-[10px] font-semibold text-warning">UNVERIFIED risk data — live tokens cannot open paper positions yet.</p>}
      {!data && <Empty text={feed.isError ? "Could not reach the market feed." : "Loading market feed…"} />}
    </div>
  );
}

export function EngineStatusPanel() {
  const connected = isEngineConfigured();
  const signals = useQuery(engineQuery("signals"));
  const risk = useQuery(engineQuery("risk"));
  const trades = useQuery(engineQuery("trades"));
  const err = (q: { isError: boolean }) => (q.isError ? "Could not reach the trading engine." : null);

  return (
    <Panel title="Trading engine" action={<span className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground"><PlugZap className="h-3.5 w-3.5" />{connected ? "CONFIGURED" : "NOT CONNECTED"}</span>}>
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs">
        <ShieldOff className="h-4 w-4 shrink-0 text-destructive" />
        <span>Live trading is <b>{LIVE_TRADING_ENABLED ? "enabled" : "disabled"}</b>. Paper trading only once the engine is connected.</span>
      </div>
      <MarketFeedStatus />
      <div className="space-y-4 text-sm">
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Risk status</p>
          {risk.data ? <p><b>{risk.data.level}</b> · {risk.data.message}</p> : <Empty text={err(risk) ?? notConnected} />}
        </div>
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Signals</p>
          {signals.data?.length ? (
            <ul className="divide-y divide-border">{signals.data.slice(0, 5).map((s) => <li key={s.id} className="flex justify-between py-1.5"><span>{s.symbol} · {s.action}</span><span className="font-mono text-xs">{Math.round(s.confidence * 100)}%</span></li>)}</ul>
          ) : <Empty text={err(signals) ?? (connected ? "No signals yet." : notConnected)} />}
        </div>
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Trade history (paper)</p>
          {trades.data?.length ? (
            <ul className="divide-y divide-border">{trades.data.slice(0, 8).map((t) => <li key={t.id} className="flex justify-between py-1.5"><span>{t.side} {t.symbol}</span><span className="font-mono text-xs">{fmtUsd(t.amount * t.priceUsd)}</span></li>)}</ul>
          ) : <Empty text={err(trades) ?? (connected ? "No trades yet." : notConnected)} />}
        </div>
      </div>
    </Panel>
  );
}
