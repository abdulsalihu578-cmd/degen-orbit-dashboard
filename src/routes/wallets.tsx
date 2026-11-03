import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, Trophy } from "lucide-react";
import { Panel } from "@/components/dashboard";
import { trackedWallets, fmtUsd, shortAddr } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/wallets")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Wallet Tracker — DEEJARH AI" },
      { name: "description", content: "Track simulated Solana wallets: buys, sells, PnL, win rate and rankings." },
      { property: "og:title", content: "Wallet Tracker — DEEJARH AI" },
      { property: "og:description", content: "Track simulated Solana wallets: buys, sells, PnL, win rate and rankings." },
    ],
  }),
  component: WalletTracker,
});

const pnlText = (n: number) => `${n >= 0 ? "+" : "-"}${fmtUsd(Math.abs(n))}`;

function WalletTracker() {
  const ranked = [...trackedWallets].sort((a, b) => b.pnl30d - a.pnl30d);
  const [sel, setSel] = useState(ranked[0]!.address);
  const w = ranked.find((x) => x.address === sel)!;
  const feed = ranked
    .flatMap((x) => x.activity.map((a) => ({ ...a, label: x.label, address: x.address })))
    .sort((a, b) => a.minsAgo - b.minsAgo);
  const totalPnl = ranked.reduce((s, x) => s + x.pnl30d, 0);
  const avgWin = Math.round(ranked.reduce((s, x) => s + x.winRate, 0) / ranked.length);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[["Wallets", String(ranked.length)], ["Combined PnL", pnlText(totalPnl)], ["Avg win rate", `${avgWin}%`]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">{l}</p>
            <p className="font-mono text-base font-semibold md:text-xl">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Wallet rankings" action={<span className="flex items-center gap-2 text-[10px] font-bold text-warning">DEMO DATA<Trophy className="h-4 w-4" /></span>}>
          <ul className="space-y-2">
            {ranked.map((x, i) => (
              <li key={x.address}>
                <button onClick={() => setSel(x.address)} className={cn("flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors", sel === x.address ? "border-primary bg-primary/10" : "border-border bg-muted/30 hover:bg-muted/60")}>
                  <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-xs font-bold", i === 0 ? "bg-brand text-primary-foreground" : "bg-accent")}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{x.label}</p>
                    <p className="font-mono text-xs text-muted-foreground">{shortAddr(x.address)}</p>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <p className={x.pnl30d >= 0 ? "text-success" : "text-destructive"}>{pnlText(x.pnl30d)}</p>
                    <p className="text-muted-foreground">{x.winRate}% win</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={w.label}>
          <div className="flex items-center gap-2 rounded-lg bg-muted/40 p-2">
            <p className="min-w-0 flex-1 break-all font-mono text-xs">{w.address}</p>
            <button aria-label="Copy address" onClick={() => navigator.clipboard?.writeText(w.address)} className="rounded p-1.5 text-muted-foreground hover:text-foreground"><Copy className="h-4 w-4" /></button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 font-mono">
            <div className="rounded-lg bg-muted/40 p-2"><p className="text-[11px] text-muted-foreground">30d PnL</p><p className={cn("text-sm", w.pnl30d >= 0 ? "text-success" : "text-destructive")}>{pnlText(w.pnl30d)}</p></div>
            <div className="rounded-lg bg-muted/40 p-2"><p className="text-[11px] text-muted-foreground">Win rate</p><p className="text-sm">{w.winRate}%</p></div>
            <div className="rounded-lg bg-muted/40 p-2"><p className="text-[11px] text-muted-foreground">Trades</p><p className="text-sm">{w.trades}</p></div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-destructive/30">
            <div className="h-full bg-success" style={{ width: `${w.winRate}%` }} />
          </div>
          <p className="mt-4 mb-2 text-xs text-muted-foreground">Recent activity</p>
          <Activity items={w.activity.map((a) => ({ ...a, label: w.label }))} />
        </Panel>
      </div>
      <Panel title="Demo activity feed" action={<span className="text-[10px] font-bold text-warning">DEMO DATA</span>}>
        <Activity items={feed} />
      </Panel>
    </div>
  );
}

function Activity({ items }: { items: { side: "Buy" | "Sell"; token: string; amountUsd: number; minsAgo: number; label: string }[] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((a, i) => (
        <li key={i} className="flex items-center gap-3 py-2.5">
          <span className={cn("w-11 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-semibold", a.side === "Buy" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive")}>{a.side}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm"><span className="font-medium">{a.token}</span> <span className="text-muted-foreground">· {a.label}</span></p>
            <p className="text-xs text-muted-foreground">{a.minsAgo}m ago</p>
          </div>
          <span className="font-mono text-sm">{fmtUsd(a.amountUsd)}</span>
        </li>
      ))}
    </ul>
  );
}
