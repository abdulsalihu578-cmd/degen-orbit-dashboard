import { useState } from "react";
import { ShieldCheck, ShieldAlert, ShieldQuestion, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { assessRugRisk, type RiskRating } from "@/lib/rug-risk";
import type { Token } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const ratingStyles: Record<RiskRating, string> = { GREEN: "bg-success/15 text-success", YELLOW: "bg-warning/15 text-warning", RED: "bg-destructive/15 text-destructive" };
export function RiskBadge({ rating, unverified = false }: { rating: RiskRating; unverified?: boolean }) {
  if (unverified) return <span className="inline-flex shrink-0 items-center gap-1 rounded bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground"><ShieldQuestion className="h-3 w-3" />UNVERIFIED</span>;
  return <span className={cn("inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold", ratingStyles[rating])}>{rating === "GREEN" ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}{rating}</span>;
}

export function RugRiskReport({ token, initiallyExpanded = false }: { token: Token; initiallyExpanded?: boolean }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const report = assessRugRisk(token);
  const live = token.source === "LIVE";
  return <section aria-label={`${token.symbol} rug-pull risk`} className="min-w-0 border-t border-border pt-3" onClick={event => event.stopPropagation()}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><RiskBadge rating={report.rating} unverified={report.unverified} /><h3 className="text-xs font-semibold">Early rug-pull risk</h3><span className={cn("text-[10px] font-semibold", live ? "text-success" : "text-warning")}>{live ? "LIVE MARKET DATA" : "DEMO DATA"}</span></div><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{report.summary}</p></div>
      {report.checks.length > 0 && <Button size="sm" variant="ghost" aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} risk checks for ${token.symbol}`} onClick={() => setExpanded(value => !value)}>{expanded ? <ChevronUp /> : <ChevronDown />}{expanded ? "Hide checks" : "Risk checks"}</Button>}
    </div>
    {expanded && report.checks.length > 0 && <div className="mt-3 space-y-3">
      <p className="text-[10px] text-muted-foreground">Sample snapshot · Nov 1, 2026, 06:00 UTC · No live monitoring</p>
      <ul className="grid gap-3 sm:grid-cols-2">{report.checks.map(check => <li key={check.name} className="min-w-0 border-l-2 border-border pl-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold">{check.name}</p><RiskBadge rating={check.rating} /></div><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{check.explanation}</p></li>)}</ul>
      <p className="text-[10px] leading-relaxed text-muted-foreground">Demo rules: RED for ≥3 developer sells/2h, ≥20% developer ownership, active mint/freeze authority, ≥50% top-10 ownership, blocked sells, ≥8 unusual transfers/15m, ≥25% liquidity loss/15m, or unlocked liquidity. YELLOW flags lesser anomalies. These sample thresholds are not validated predictions.</p>
    </div>}
  </section>;
}
