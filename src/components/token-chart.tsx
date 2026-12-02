import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chartTimeframes, simulatedCandles, type ChartTimeframe, type SimulatedCandle } from "@/lib/simulated-candles";
import { fmtPct, fmtUsd, shortAddr, type Token } from "@/lib/mock-data";
import { useTokenDetail } from "@/hooks/use-market-data";
import { cn } from "@/lib/utils";
import { RugRiskReport } from "@/components/rug-risk-report";

export function TokenChart({ token, onClose }: { token: Token; onClose: () => void }) {
  const live = token.source === "LIVE";
  const detail = useTokenDetail(live ? token.address : undefined);
  const active = detail.data?.token ?? token;
  const mint = detail.data?.mint ?? null;
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("5m");
  const candles = useMemo(() => simulatedCandles(active, timeframe), [active, timeframe]);
  const [hovered, setHovered] = useState<SimulatedCandle | undefined>();
  const [status, setStatus] = useState("Loading chart…");
  const container = useRef<HTMLDivElement>(null);
  const first = candles[0];
  const last = candles.at(-1);
  const current = hovered ?? last;
  const movement = first && last ? (last.close / first.open - 1) * 100 : 0;
  const updatedAt = detail.data ? new Date(detail.data.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    setHovered(undefined);
    setStatus("Loading chart…");
    async function mount() {
      const { createChart, CandlestickSeries, HistogramSeries, ColorType } = await import("lightweight-charts");
      const element = container.current;
      if (disposed || !element) return;
      const css = getComputedStyle(element);
      // The chart library parses RGB, while the design system uses OKLCH.
      const swatch = document.createElement("canvas");
      swatch.width = 1;
      swatch.height = 1;
      const painter = swatch.getContext("2d");
      if (!painter) throw new Error("Canvas rendering unavailable");
      const color = (tokenName: string) => {
        painter.clearRect(0, 0, 1, 1);
        painter.fillStyle = css.getPropertyValue(tokenName).trim();
        painter.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0, a = 255] = painter.getImageData(0, 0, 1, 1).data;
        return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
      };
      const success = color("--success");
      const destructive = color("--destructive");
      const chart = createChart(element, {
        autoSize: true,
        layout: { background: { type: ColorType.Solid, color: color("--background") }, textColor: color("--muted-foreground"), fontFamily: "JetBrains Mono, monospace", fontSize: 10, attributionLogo: true },
        grid: { vertLines: { color: color("--border") }, horzLines: { color: color("--border") } },
        rightPriceScale: { borderColor: color("--border") },
        timeScale: { timeVisible: timeframe !== "24h", secondsVisible: false, borderColor: color("--border") },
      });
      cleanup = () => chart.remove();
      const precision = Math.max(2, Math.min(10, Math.ceil(-Math.log10(active.price)) + 3));
      const price = chart.addSeries(CandlestickSeries, { upColor: success, downColor: destructive, wickUpColor: success, wickDownColor: destructive, borderVisible: false, priceFormat: { type: "price", precision, minMove: 10 ** -precision } });
      price.setData(candles.map(({ volume, ...candle }) => ({ ...candle, time: candle.time as import("lightweight-charts").UTCTimestamp })));
      const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false }, 1);
      volume.setData(candles.map(c => ({ time: c.time as import("lightweight-charts").UTCTimestamp, value: c.volume, color: c.close >= c.open ? success : destructive })));
      chart.panes()[1]?.setHeight(90);
      chart.timeScale().fitContent();
      chart.subscribeCrosshairMove(param => setHovered(candles.find(c => c.time === param.time)));
      setStatus("");
    }
    mount().catch(() => { if (!disposed) setStatus("Chart unavailable. Please close and reopen."); });
    return () => { disposed = true; cleanup(); };
  }, [candles, timeframe, active.price]);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-5xl max-h-[92dvh] overflow-y-auto rounded-lg p-3 sm:p-6">
        <DialogHeader className="pr-7 text-left">
          <DialogTitle className="tracking-normal">{token.symbol} / USD <span className="text-sm font-normal text-muted-foreground">{token.name}</span></DialogTitle>
          <DialogDescription>
            {live ? (
              <><span className="font-semibold text-success">LIVE</span> · DexScreener market data{updatedAt ? ` · ${updatedAt}` : ""} · candles are illustrative samples</>
            ) : (
              <><span className="font-semibold text-warning">DEMO DATA</span> · Sample prices and volume · No live market API</>
            )}
          </DialogDescription>
        </DialogHeader>
        {token.suspicious && <p className="text-xs font-semibold text-destructive">Suspicious token — do not trade · {token.warnings?.join(" · ")}</p>}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="font-mono text-2xl font-semibold">{fmtUsd(active.price)}</p><p className={cn("font-mono text-xs", movement >= 0 ? "text-success" : "text-destructive")}>{fmtPct(movement)} · displayed period</p></div>
          <div role="group" aria-label="Chart timeframe" className="flex gap-1">
            {(Object.keys(chartTimeframes) as ChartTimeframe[]).map(value => <Button key={value} size="sm" variant={timeframe === value ? "default" : "secondary"} aria-pressed={timeframe === value} onClick={() => setTimeframe(value)}>{value}</Button>)}
          </div>
        </div>
        {live && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] sm:grid-cols-4 sm:text-xs" aria-label="Live market data">
            <p><span className="text-muted-foreground">Liquidity </span>{fmtUsd(active.liquidity)}</p>
            <p><span className="text-muted-foreground">Vol 24h </span>{fmtUsd(active.volume24h)}</p>
            <p><span className="text-muted-foreground">MCap </span>{fmtUsd(active.mcap)}</p>
            <p><span className="text-muted-foreground">Holders </span><span className="font-semibold text-warning">UNVERIFIED</span></p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] sm:grid-cols-5 sm:text-xs" aria-label="Candle details">
          {current && ([['Open', current.open], ['High', current.high], ['Low', current.low], ['Close', current.close], ['Volume USD', current.volume]] as const).map(([label, value]) => <p key={label}><span className="text-muted-foreground">{label} </span>{fmtUsd(value)}</p>)}
        </div>
        <div className="relative">
          <div ref={container} role="img" aria-label={`${token.symbol} ${live ? "illustrative" : "simulated"} ${timeframe} candlestick and volume chart`} className="h-[360px] w-full sm:h-[460px]" />
          {status && <p role="status" className="absolute inset-0 grid place-items-center bg-background text-sm text-muted-foreground">{status}</p>}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Volume · USD · {timeframe} candles</span><span>{live ? "Illustrative candles · not live OHLCV" : "Sample clock: Nov 1, 2026 · UTC"}</span></div>
        {live && (
          <section aria-label="Solana mint information" className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Mint · Solana RPC</p>
            {mint ? (
              <div className="grid gap-x-3 gap-y-1 font-mono text-[10px] sm:grid-cols-2 sm:text-xs">
                <p><span className="text-muted-foreground">Mint authority </span>{mint.mintAuthority ? <span className="text-warning">{shortAddr(mint.mintAuthority)} · ACTIVE</span> : <span className="text-success">REVOKED</span>}</p>
                <p><span className="text-muted-foreground">Freeze authority </span>{mint.freezeAuthority ? <span className="text-warning">{shortAddr(mint.freezeAuthority)} · ACTIVE</span> : <span className="text-success">REVOKED</span>}</p>
                <p><span className="text-muted-foreground">Decimals </span>{mint.decimals ?? "—"}</p>
                <p className="truncate"><span className="text-muted-foreground">Supply </span>{mint.supply ?? "—"}</p>
              </div>
            ) : (
              <p className="font-mono text-[10px] text-muted-foreground sm:text-xs">UNVERIFIED — mint account not available from the public RPC.</p>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">Holder count, developer wallets and liquidity-lock status are not available from DexScreener, so they stay UNVERIFIED. No live risk monitoring.</p>
          </section>
        )}
        <RugRiskReport token={active} />
      </DialogContent>
    </Dialog>
  );
}
