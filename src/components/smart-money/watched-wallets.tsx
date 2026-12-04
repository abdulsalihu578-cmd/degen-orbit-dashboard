import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WatchEntry } from "@/lib/smart-money";
import { cn } from "@/lib/utils";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

export function WatchedWallets({
  watchlist,
  maxWallets,
  providerConfigured,
  adding,
  removing,
  error,
  onAdd,
  onRemove,
}: {
  watchlist: WatchEntry[];
  maxWallets: number;
  providerConfigured: boolean;
  adding: boolean;
  removing: boolean;
  error: string | null;
  onAdd: (address: string, label?: string) => void;
  onRemove: (address: string) => void;
}) {
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const full = watchlist.length >= maxWallets;

  return (
    <Panel
      title="Watched wallets"
      action={
        <span className="font-mono text-[10px] text-muted-foreground">
          {watchlist.length}/{maxWallets}
        </span>
      }
    >
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!address.trim() || full) return;
          onAdd(address.trim(), label.trim() || undefined);
          setAddress("");
          setLabel("");
        }}
      >
        <Input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Solana wallet address"
          aria-label="Solana wallet address"
          className="font-mono text-xs"
        />
        <div className="flex gap-2">
          <Input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Label (optional)"
            aria-label="Wallet label"
            maxLength={40}
            className="text-xs"
          />
          <Button type="submit" size="sm" disabled={adding || full || !address.trim()}>
            <Plus className="h-3.5 w-3.5" />
            {adding ? "Adding" : "Watch"}
          </Button>
        </div>
      </form>

      {!providerConfigured && (
        <p className="mt-2 rounded-lg bg-warning/10 p-2 text-[11px] text-warning">
          Manual selection works now; trade history needs a Helius key. Wallets are saved and
          analysed as soon as it is added.
        </p>
      )}
      {full && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Limit reached — remove a wallet to track another.
        </p>
      )}
      {error && <p className="mt-2 text-[11px] text-destructive">{error}</p>}

      {watchlist.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
          Nothing watched yet. Wallets are only ever watched, never signed for.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {watchlist.map((entry) => (
            <li key={entry.address} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{entry.label ?? short(entry.address)}</p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {short(entry.address)} ·{" "}
                  {entry.source === "DISCOVERED" ? "auto-discovered" : "manual"}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Stop watching ${entry.address}`}
                disabled={removing}
                onClick={() => onRemove(entry.address)}
                className={cn(
                  "rounded p-1.5 text-muted-foreground hover:text-destructive",
                  removing && "opacity-50",
                )}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
