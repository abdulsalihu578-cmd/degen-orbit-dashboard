import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chartTimeframes, simulatedCandles, type ChartTimeframe, type SimulatedCandle } from "@/lib/simulated-candles";
import { fmtPct, fmtUsd, type Token } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { RugRiskReport } from "@/components/rug-risk-report";

export function TokenChart({ token, onClose }: { token: Token; onClose: () => void }) {
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("5m");
  const candles = useMemo(() => simulatedCandles(token, timeframe), [token, timeframe]);
  const [hovered, setHovered] = useState<SimulatedCandle | undefined>();
  const [status, setStatus] = useState("Loading chart…");
  const container = useRef<HTMLDivElement>(null);
  const first = candles[0];
  const last = candles.at(-1);
  const current = hovered ?? last;
  const movement = first && last ? (last.close / first.open - 1) * 100 : 0;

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
      const precision = Math.max(2, Math.min(10, Math.ceil(-Math.log10(token.price)) + 3));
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
  }, [candles, timeframe, token.price]);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-5xl max-h-[92dvh] overflow-y-auto rounded-lg p-3 sm:p-6">
        <DialogHeader className="pr-7 text-left">
          <DialogTitle className="tracking-normal">{token.symbol} / USD <span className="text-sm font-normal text-muted-foreground">{token.name}</span></DialogTitle>
          <DialogDescription><span className="font-semibold text-warning">SIMULATED DATA</span> · Sample prices and volume · No live market API</DialogDescription>
        </DialogHeader>
        {token.suspicious && <p className="text-xs font-semibold text-destructive">Suspicious token — do not trade · {token.warnings?.join(" · ")}</p>}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="font-mono text-2xl font-semibold">{fmtUsd(token.price)}</p><p className={cn("font-mono text-xs", movement >= 0 ? "text-success" : "text-destructive")}>{fmtPct(movement)} · displayed period</p></div>
          <div role="group" aria-label="Chart timeframe" className="flex gap-1">
            {(Object.keys(chartTimeframes) as ChartTimeframe[]).map(value => <Button key={value} size="sm" variant={timeframe === value ? "default" : "secondary"} aria-pressed={timeframe === value} onClick={() => setTimeframe(value)}>{value}</Button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] sm:grid-cols-5 sm:text-xs" aria-label="Candle details">
          {current && ([['Open', current.open], ['High', current.high], ['Low', current.low], ['Close', current.close], ['Volume USD', current.volume]] as const).map(([label, value]) => <p key={label}><span className="text-muted-foreground">{label} </span>{fmtUsd(value)}</p>)}
        </div>
        <div className="relative">
          <div ref={container} role="img" aria-label={`${token.symbol} simulated ${timeframe} candlestick and volume chart`} className="h-[360px] w-full sm:h-[460px]" />
          {status && <p role="status" className="absolute inset-0 grid place-items-center bg-background text-sm text-muted-foreground">{status}</p>}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Volume · USD · {timeframe} candles</span><span>Sample clock: Nov 1, 2026 · UTC</span></div>
        <RugRiskReport token={token} />
      </DialogContent>
    </Dialog>
  );
}