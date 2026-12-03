import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { engineConfig, engineQuery } from "@/lib/engine-api";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Search, TrendingUp, TrendingDown, Sparkles, OctagonAlert, Clock, ChartCandlestick } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TokenChart } from "@/components/token-chart";
import { RiskBadge, RugRiskReport } from "@/components/rug-risk-report";
import { DataSourceBadge } from "@/components/data-source-badge";
import { assessRugRisk, type RiskRating } from "@/lib/rug-risk";
import { holdings, market as demoMarket, portfolioHistory, tokens as demoTokens, fmtPct, fmtUsd, type Token } from "@/lib/mock-data";
import { useLiveMarket } from "@/hooks/use-market-data";
import type { LiveMarketResult } from "@/lib/market-data";
import { cn } from "@/lib/utils";

type LiveMarket = Extract<LiveMarketResult, { source: "LIVE" }>;

function selectLiveMarket(data: LiveMarketResult | undefined): LiveMarket | null {
  return data && data.source === "LIVE" ? data : null;
}

export function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string | undefined }) {
  return (
    <section className={cn("rounded-xl border border-border bg-card p-4 md:p-5", className)}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Change({ v }: { v: number }) {
  const up = v >= 0;
  return (
    <span className={cn("inline-flex items-center gap-1 font-mono text-xs", up ? "text-success" : "text-destructive")}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {fmtPct(v)}
    </span>
  );
}

function Stat({ label, value, change }: { label: string; value: string; change?: number | null | undefined }) {
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold">{value}</p>
      {change != null && <Change v={change} />}
    </div>
  );
}

export function PortfolioOverview() {
  const engine = useQuery(engineQuery("portfolio"));
  const balance = engine.data?.equityUsd ?? engineConfig.paperStartingBalance;
  const pnl = engine.data ? engine.data.realizedPnlUsd + engine.data.unrealizedPnlUsd : null;
  return (
    <Panel title="Portfolio overview" action={<span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">{engine.data ? "PAPER TRADING" : "DEMO DATA"}</span>}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Paper-trading balance</p>
          <p className="font-mono text-3xl font-bold">{fmtUsd(balance)}</p>
          <p className="text-xs text-muted-foreground">Starting balance {fmtUsd(engineConfig.paperStartingBalance)} · live trading disabled</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-right">
          <Stat label="Paper P&L" value={pnl === null ? "—" : fmtUsd(pnl)} />
          <Stat label="Engine" value={engine.data ? "Online" : "Offline"} />
        </div>
      </div>
      <p className="mt-4 text-xs font-semibold text-warning">DEMO DATA below — illustrative sample, not actual performance</p>
      <div className="mt-4 h-44">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={portfolioHistory}>
            <defs>
              <linearGradient id="pv" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="day" hide />
            <YAxis hide domain={["dataMin - 500", "dataMax + 500"]} />
            <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} formatter={(v: number) => fmtUsd(v)} />
            <Area type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2} fill="url(#pv)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-4 divide-y divide-border">
        {holdings.map((h) => (
          <li key={h.symbol} className="flex items-center justify-between py-2.5">
            <div className="flex items-center gap-3">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-accent font-mono text-[10px] font-bold">{h.symbol.slice(0, 3)}</div>
              <div>
                <p className="text-sm font-medium">{h.symbol}</p>
                <p className="font-mono text-xs text-muted-foreground">{h.amount.toLocaleString()}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm">{fmtUsd(h.value)}</p>
              <Change v={h.change24h} />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function MarketOverview() {
  const live = useLiveMarket();
  const result = live.data;
  const market = selectLiveMarket(result);
  const movers = [...(market ? market.tokens : demoTokens)].sort((a, b) => b.change24h - a.change24h).slice(0, 4);
  const breadth = market ? market.market.breadth : demoMarket.sentiment;
  return (
    <Panel title="Market overview" action={<DataSourceBadge source={market ? "LIVE" : "DEMO"} updatedAt={result?.updatedAt} stale={result?.stale} />}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat
          label="SOL"
          value={market ? (market.market.solPrice === null ? "—" : fmtUsd(market.market.solPrice)) : fmtUsd(demoMarket.solPrice)}
          change={market ? market.market.solChange : demoMarket.solChange}
        />
        <Stat
          label={market ? "Tracked market cap" : "Meme market cap"}
          value={fmtUsd(market ? market.market.trackedMcap : demoMarket.memeMcap)}
          change={market ? undefined : demoMarket.memeMcapChange}
        />
        <Stat
          label={market ? "Tracked volume 24h" : "DEX volume 24h"}
          value={fmtUsd(market ? market.market.trackedVolume24h : demoMarket.dexVolume)}
        />
        <Stat
          label={market ? "Tracked tokens" : "New launches"}
          value={market ? market.market.trackedCount.toString() : demoMarket.newLaunches.toLocaleString()}
        />
      </div>
      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-muted-foreground">
          <span>{market ? "Market breadth" : "Sentiment"}</span>
          <span className="font-mono text-foreground">{market ? `${breadth}% up 24h` : `${demoMarket.sentiment} · Greed`}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand" style={{ width: `${breadth}%` }} />
        </div>
      </div>
      <p className="mt-5 mb-2 text-xs text-muted-foreground">Top movers (24h)</p>
      <div className="grid grid-cols-2 gap-2">
        {movers.map((t) => (
          <div key={t.address ?? t.symbol} className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
            <span className="truncate text-sm font-medium">{t.symbol}</span>
            <Change v={t.change24h} />
          </div>
        ))}
      </div>
    </Panel>
  );
}

const signalStyle: Record<Token["signal"], string> = {
  Buy: "bg-primary text-primary-foreground",
  Watch: "bg-secondary text-secondary-foreground",
  Avoid: "bg-destructive/20 text-destructive",
  Unverified: "bg-muted text-muted-foreground",
};

const tokenKey = (token: Token) => token.address ?? token.symbol;
const holderLabel = (holders: number | null) => (holders === null ? "UNVERIFIED" : holders.toLocaleString());

function TokenStatus({ token }: { token: Token }) {
  const report = assessRugRisk(token);
  if (report.unverified) return <RiskBadge rating={report.rating} unverified />;
  const signal = report.rating === "RED" ? "Avoid" : token.signal;
  return (
    <>
      <span className={cn("rounded px-2 py-0.5 text-[10px] font-semibold", signalStyle[signal])}>{signal}</span>
      <RiskBadge rating={report.rating} />
    </>
  );
}

export function TokenScanner({ className }: { className?: string }) {
  const live = useLiveMarket();
  const result = live.data;
  const market = selectLiveMarket(result);
  const source = market ? "LIVE" : "DEMO";
  const sourceTokens = market ? market.tokens : demoTokens;
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [risk, setRisk] = useState<"All" | RiskRating | "Suspicious" | "New">("All");
  const selectedToken = selectedKey ? sourceTokens.find((t) => tokenKey(t) === selectedKey) ?? null : null;
  const list = useMemo(
    () =>
      sourceTokens
        .filter((t) => {
          if (risk === "Suspicious") return t.suspicious || assessRugRisk(t).rating === "RED";
          if (risk === "New") return t.ageHours !== null && t.ageHours < 24;
          return risk === "All" || assessRugRisk(t).rating === risk;
        })
        .filter((t) => (t.symbol + t.name + (t.address ?? "")).toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (b.aiScore ?? 0) - (a.aiScore ?? 0) || b.volume24h - a.volume24h),
    [sourceTokens, q, risk],
  );
  return (
    <Panel className={className} title="Token scanner" action={<span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-muted-foreground" /><DataSourceBadge source={source} updatedAt={result?.updatedAt} stale={result?.stale} /></span>}>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search token or paste mint…" className="pl-9" />
        </div>
        <div className="flex gap-1 overflow-x-auto">
          {(["All", "New", "GREEN", "YELLOW", "RED", "Suspicious"] as const).map((r) => (
            <Button size="sm" variant={risk === r ? "default" : "secondary"} aria-pressed={risk === r} key={r} onClick={() => setRisk(r)}>
              {r}
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        {list.map((t) => (
          <div key={tokenKey(t)} onClick={() => setSelectedKey(tokenKey(t))} className={cn("grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg border p-3 transition-colors hover:bg-accent/30 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto] md:items-center", t.suspicious ? "border-destructive/60 bg-destructive/5" : "border-border bg-muted/30")}>
            <div className="flex items-center gap-3">
              <div
                className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full font-mono text-xs font-bold"
                style={{ background: t.aiScore === null ? "var(--muted)" : `conic-gradient(var(--primary) ${t.aiScore * 3.6}deg, var(--muted) 0)` }}
                title={t.aiScore === null ? "No AI score for live market data" : `AI score ${t.aiScore}`}
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-card">{t.aiScore ?? "—"}</span>
              </div>
              <div className="min-w-0">
                <Button variant="link" onClick={(event) => { event.stopPropagation(); setSelectedKey(tokenKey(t)); }} aria-label={`Open ${t.symbol} chart`} className="h-auto max-w-full justify-start whitespace-normal p-0 text-left text-sm font-semibold text-foreground">
                  {t.symbol} <span className="font-normal text-muted-foreground">{t.name}</span>
                  {t.ageHours !== null && t.ageHours < 24 && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded bg-primary/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-primary">
                      <Clock className="h-2.5 w-2.5" />NEW · {Number(t.ageHours.toFixed(1))}h
                    </span>
                  )}
                </Button>
                <p className="font-mono text-xs text-muted-foreground">{fmtUsd(t.price)} · <Change v={t.change24h} /></p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 md:hidden">
              <TokenStatus token={t} />
            </div>
            <div className="col-span-2 grid grid-cols-4 gap-2 font-mono text-xs md:col-span-3">
              <div><p className="text-muted-foreground">Liq</p>{fmtUsd(t.liquidity)}</div>
              <div><p className="text-muted-foreground">Vol 24h</p>{fmtUsd(t.volume24h)}</div>
              <div><p className="text-muted-foreground">MCap</p>{fmtUsd(t.mcap)}</div>
              <div><p className="text-muted-foreground">Holders</p>{holderLabel(t.holders)}</div>
            </div>
            {t.suspicious && (
              <div className="col-span-2 rounded-md border border-destructive/50 bg-destructive/10 p-2.5 md:col-span-5">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-destructive">
                  <OctagonAlert className="h-3.5 w-3.5" /> Suspicious token — do not trade
                </p>
                <ul className="mt-1.5 space-y-0.5">
                  {t.warnings?.map((w) => (
                    <li key={w} className="flex items-start gap-1.5 text-xs text-destructive/90">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-destructive" />{w}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="hidden flex-col items-end gap-1 md:flex">
              <TokenStatus token={t} />
            </div>
            <div className="col-span-2 md:col-span-5"><RugRiskReport token={t} /></div>
            <div className="col-span-2 flex justify-end md:col-span-5"><Button size="sm" variant="outline" aria-label={`View Chart for ${t.symbol}`} onClick={(event) => { event.stopPropagation(); setSelectedKey(tokenKey(t)); }}><ChartCandlestick />View Chart</Button></div>
          </div>
        ))}
        {list.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No tokens match.</p>}
      </div>
      {selectedToken && <TokenChart key={tokenKey(selectedToken)} token={selectedToken} onClose={() => setSelectedKey(null)} />}
    </Panel>
  );
}
