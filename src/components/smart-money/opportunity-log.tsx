import { Panel } from "@/components/dashboard";
import { fmtUsd } from "@/lib/mock-data";
import type { OpportunityView } from "@/lib/smart-money";
import { cn } from "@/lib/utils";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

function actionClass(action: string): string {
  if (action === "BUY") return "bg-success/15 text-success";
  if (action === "SKIP") return "bg-warning/15 text-warning";
  if (action === "CLOSE" || action === "EMERGENCY_CLOSE")
    return "bg-destructive/15 text-destructive";
  return "bg-muted text-muted-foreground";
}

const fmt = (value: number | null, suffix = "") => (value === null ? "—" : `${value}${suffix}`);

// Every decision is shown with the reason it was made: an approved copy entry
// and a rejected one look equally explicit.
export function OpportunityLog({ opportunities }: { opportunities: OpportunityView[] }) {
  const approved = opportunities.filter((row) => row.opened).length;
  const rejected = opportunities.filter((row) => row.action === "SKIP").length;

  return (
    <Panel
      title="Investigations & decisions"
      action={
        <span className="font-mono text-[10px] text-muted-foreground">
          {approved} approved · {rejected} rejected
        </span>
      }
    >
      {opportunities.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
          No decisions yet. A tracked buy is investigated here before DEEJARH acts — or declines.
        </p>
      ) : (
        <ul className="space-y-2">
          {opportunities.map((row, index) => (
            <li
              key={`${row.signature ?? index}:${row.action}`}
              className="rounded-lg border border-border bg-muted/30 p-2.5"
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold",
                    actionClass(row.action),
                  )}
                >
                  {row.action}
                </span>
                <p className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-medium">{row.symbol ?? short(row.mint)}</span>
                  {row.wallet && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {row.walletLabel ?? short(row.wallet)}
                    </span>
                  )}
                </p>
                {row.opened && row.amountUSD !== null && (
                  <span className="shrink-0 font-mono text-[11px]">{fmtUsd(row.amountUSD)}</span>
                )}
                {row.profitLossUSD !== null && (
                  <span
                    className={cn(
                      "shrink-0 font-mono text-[11px]",
                      row.profitLossUSD >= 0 ? "text-success" : "text-destructive",
                    )}
                  >
                    {fmtUsd(row.profitLossUSD)}
                  </span>
                )}
              </div>

              {row.reasons.length > 0 && (
                <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                  {row.reasons.join(" · ")}
                </p>
              )}
              {row.exitReason && (
                <p className="mt-1 text-[10px] text-muted-foreground">Exit: {row.exitReason}</p>
              )}

              <details className="mt-1.5">
                <summary className="cursor-pointer text-[10px] font-semibold text-muted-foreground">
                  Investigation detail
                </summary>
                <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-[10px] text-muted-foreground">
                  <span>Entry lag {fmt(row.entry?.lagSeconds ?? null, "s")}</span>
                  <span>Drift {fmt(row.entry?.driftPercent ?? null, "%")}</span>
                  <span>Slip est. {fmt(row.entry?.slippageEstimatePercent ?? null, "%")}</span>
                  <span>Round trip {fmt(row.entry?.roundTripCostPercent ?? null, "%")}</span>
                  <span>Signal {row.signal ?? "—"}</span>
                  <span>Risk {fmt(row.riskScore, "/100")}</span>
                  <span>Trader score {fmt(row.traderScore)}</span>
                  <span>Grade {row.traderGrade ?? "—"}</span>
                </div>
                {row.gates.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5">
                    {row.gates.map((gate) => (
                      <li key={gate.code} className="font-mono text-[10px]">
                        <span className={gate.passed ? "text-success" : "text-destructive"}>
                          {gate.passed ? "PASS" : "FAIL"}
                        </span>{" "}
                        <span className="text-muted-foreground">
                          {gate.code}
                          {gate.detail ? ` — ${gate.detail}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {(row.safetyBlockers.length > 0 || row.unverified.length > 0) && (
                  <p className="mt-1.5 text-[10px] text-muted-foreground">
                    {row.safetyBlockers.length > 0 && (
                      <>Blocked: {row.safetyBlockers.join(", ")}. </>
                    )}
                    {row.unverified.length > 0 && <>Unverified: {row.unverified.join(", ")}.</>}
                  </p>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
