// Server-only on-chain token safety. Only verifiable observations are returned:
// mint/freeze authority from the mint account, and holder concentration from the
// largest token accounts plus their owners. Holder count is NOT available from
// plain RPC, so it stays null and is reported as unverified.

import { cached } from "../../market-data/http";
import { parseMintAccount } from "../../market-data/solana-rpc";
import { CREDIT_COST, type CreditMeter } from "../credits";
import { rpcCall } from "./helius";

const TTL_MS = 60_000;

export type OnChainSafety = {
  mintAuthorityRevoked: boolean | null;
  freezeAuthorityAbsent: boolean | null;
  top10HolderPercent: number | null;
  holderCount: number | null;
  supply: string | null;
};

export const UNVERIFIED_SAFETY: OnChainSafety = {
  mintAuthorityRevoked: null,
  freezeAuthorityAbsent: null,
  top10HolderPercent: null,
  holderCount: null,
  supply: null,
};

type LargestAccount = { address?: string; uiAmount?: number | null; uiAmountString?: string };

type LargestResult = { value?: LargestAccount[] };

type MultipleAccountsResult = {
  value?: ({ data?: { parsed?: { info?: { owner?: string } } } } | null)[];
};

export function top10PercentFromOwners(amounts: number[], totalSupply: number): number | null {
  if (!Number.isFinite(totalSupply) || totalSupply <= 0) return null;
  const byOwner = amounts.filter((value) => Number.isFinite(value) && value > 0);
  if (byOwner.length === 0) return null;
  const top = byOwner.slice(0, 10).reduce((sum, value) => sum + value, 0);
  return Math.min(100, (top / totalSupply) * 100);
}

async function loadSafety(mint: string, meter?: CreditMeter): Promise<OnChainSafety> {
  try {
    const [account, largest] = await Promise.all([
      rpcCall<{ value?: unknown }>("getAccountInfo", [mint, { encoding: "jsonParsed" }], meter),
      rpcCall<LargestResult>("getTokenLargestAccounts", [mint], meter),
    ]);

    const info = parseMintAccount(mint, account?.value ?? null);
    const entries = Array.isArray(largest?.value) ? largest.value : [];
    const addresses = entries
      .map((entry) => entry?.address)
      .filter((address): address is string => typeof address === "string" && address.length > 0)
      .slice(0, 20);

    let top10HolderPercent: number | null = null;

    if (addresses.length > 0 && info?.supply) {
      const decimals = info.decimals ?? 0;
      const totalSupply = Number(info.supply) / 10 ** decimals;
      // One more credit: map token accounts to their owners so concentration is
      // measured per wallet, not per account.
      const owners = await rpcCall<MultipleAccountsResult>(
        "getMultipleAccounts",
        [addresses, { encoding: "jsonParsed" }],
        meter,
      );

      const perOwner = new Map<string, number>();
      entries.forEach((entry, index) => {
        const owner = owners?.value?.[index]?.data?.parsed?.info?.owner;
        const amount = Number(entry?.uiAmountString ?? entry?.uiAmount ?? 0);
        if (!owner || !Number.isFinite(amount)) return;
        perOwner.set(owner, (perOwner.get(owner) ?? 0) + amount);
      });

      const amounts = [...perOwner.values()].sort((a, b) => b - a);
      top10HolderPercent = top10PercentFromOwners(amounts, totalSupply);
    }

    return {
      mintAuthorityRevoked: info ? info.mintAuthority === null : null,
      freezeAuthorityAbsent: info ? info.freezeAuthority === null : null,
      top10HolderPercent,
      // Plain RPC cannot count holders; leave it unverified rather than guess.
      holderCount: null,
      supply: info?.supply ?? null,
    };
  } catch {
    // A provider failure is not evidence of safety.
    return { ...UNVERIFIED_SAFETY };
  }
}

export function fetchOnChainSafety(mint: string, meter?: CreditMeter): Promise<OnChainSafety> {
  // Three metered RPC calls on a cache miss, which is what
  // CREDIT_COST.tokenSafetyScan budgets for.
  return cached(`smart-money:safety:${mint}`, TTL_MS, () => loadSafety(mint, meter));
}
