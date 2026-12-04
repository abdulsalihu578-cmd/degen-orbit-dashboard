// Server-only Helius adapter (free tier). Uses plain JSON-RPC so every call
// costs one standard credit: signature lists for polling, and parsed
// transactions for the swaps themselves. No Enhanced Transactions API (100
// credits per call) and no websocket, so the free plan stays comfortable.

import { fetchJson, readServerEnv } from "../../market-data/http";
import { CREDIT_COST, type CreditMeter } from "../credits";
import type { TraderTrade } from "../types";

const SOL_MINT = "So11111111111111111111111111111111111111112";
// Below this SOL leg a transaction is a transfer or a token-for-token swap, not
// a SOL-quoted trade we can price honestly.
const MIN_SOL_LEG = 0.001;

export function heliusApiKey(): string | null {
  const key = readServerEnv("HELIUS_API_KEY")?.trim();
  return key ? key : null;
}

export function heliusConfigured(): boolean {
  return heliusApiKey() !== null;
}

export type SignatureInfo = {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown;
};

type TokenBalanceEntry = {
  mint?: string;
  owner?: string;
  uiTokenAmount?: {
    amount?: string;
    decimals?: number;
    uiAmount?: number | null;
    uiAmountString?: string;
  };
};

export type ParsedTransaction = {
  blockTime?: number | null;
  slot?: number;
  meta?: {
    err?: unknown;
    fee?: number;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: TokenBalanceEntry[];
    postTokenBalances?: TokenBalanceEntry[];
  } | null;
  transaction?: {
    message?: { accountKeys?: (string | { pubkey?: string; signer?: boolean })[] };
  };
};

// Signers of a transaction are the wallets that actually traded. Used by
// discovery to find candidate traders on a busy token.
export function signerWallets(tx: ParsedTransaction | null): string[] {
  const keys = tx?.transaction?.message?.accountKeys ?? [];
  const wallets: string[] = [];
  for (const key of keys) {
    if (typeof key === "string") continue;
    if (key.signer === true && typeof key.pubkey === "string" && key.pubkey) {
      wallets.push(key.pubkey);
    }
  }
  return wallets;
}

type RpcEnvelope = { result?: unknown; error?: { message?: string } };

export async function rpcCall<T>(
  method: string,
  params: unknown[],
  meter?: CreditMeter,
): Promise<T> {
  const key = heliusApiKey();
  if (!key) throw new Error("HELIUS_API_KEY is not configured.");
  meter?.spend(CREDIT_COST.standardRpcCall);
  const data = await fetchJson<RpcEnvelope>(`https://mainnet.helius-rpc.com/?api-key=${key}`, {
    key: "helius:rpc",
    limit: 8,
    windowMs: 1000,
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    timeoutMs: 10000,
  });
  if (data.error) throw new Error(data.error.message ?? "Helius RPC error");
  return data.result as T;
}

export async function listSignatures(
  address: string,
  limit = 20,
  meter?: CreditMeter,
): Promise<SignatureInfo[]> {
  const result = await rpcCall<unknown>("getSignaturesForAddress", [address, { limit }], meter);
  if (!Array.isArray(result)) return [];
  return result
    .map((entry) => {
      const row = entry as {
        signature?: string;
        slot?: number;
        blockTime?: number | null;
        err?: unknown;
      };
      if (!row?.signature || !Number.isFinite(row.slot)) return null;
      return {
        signature: row.signature,
        slot: row.slot as number,
        blockTime: typeof row.blockTime === "number" ? row.blockTime : null,
        err: row.err ?? null,
      } satisfies SignatureInfo;
    })
    .filter((row): row is SignatureInfo => row !== null);
}

export async function getParsedTransaction(
  signature: string,
  meter?: CreditMeter,
): Promise<ParsedTransaction | null> {
  return rpcCall<ParsedTransaction | null>(
    "getTransaction",
    [
      signature,
      { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
    ],
    meter,
  );
}

function amountOf(entry: TokenBalanceEntry): number {
  const raw = entry.uiTokenAmount?.uiAmountString ?? entry.uiTokenAmount?.uiAmount ?? 0;
  const value = Number(raw);
  return Number.isFinite(value) ? value : 0;
}

// Derives one SOL-quoted swap for `wallet` from a parsed transaction:
// the wallet's lamport delta is the SOL leg, its largest token delta is the
// token leg. Anything else (transfers, airdrops, token-for-token swaps, failed
// transactions) returns null rather than an invented trade.
export function parseWalletSwap(
  tx: ParsedTransaction | null,
  wallet: string,
  fallback: { signature: string; slot: number },
): TraderTrade | null {
  const meta = tx?.meta;
  if (!tx || !meta || meta.err) return null;

  const keys = (tx.transaction?.message?.accountKeys ?? []).map((key) =>
    typeof key === "string" ? key : (key.pubkey ?? ""),
  );
  const index = keys.indexOf(wallet);
  if (index < 0) return null;

  const pre = meta.preBalances?.[index];
  const post = meta.postBalances?.[index];
  if (!Number.isFinite(pre) || !Number.isFinite(post)) return null;
  const lamportDelta = (post as number) - (pre as number);

  const balances = new Map<string, { pre: number; post: number }>();
  const collect = (entries: TokenBalanceEntry[] | undefined, field: "pre" | "post") => {
    for (const entry of entries ?? []) {
      if (entry?.owner !== wallet || !entry.mint) continue;
      const current = balances.get(entry.mint) ?? { pre: 0, post: 0 };
      current[field] += amountOf(entry);
      balances.set(entry.mint, current);
    }
  };
  collect(meta.preTokenBalances, "pre");
  collect(meta.postTokenBalances, "post");

  let bestMint: string | null = null;
  let bestDelta = 0;
  let bestPost = 0;
  for (const [mint, entry] of balances) {
    if (mint === SOL_MINT) continue;
    const delta = entry.post - entry.pre;
    if (Math.abs(delta) > Math.abs(bestDelta)) {
      bestMint = mint;
      bestDelta = delta;
      bestPost = entry.post;
    }
  }

  if (!bestMint || Math.abs(bestDelta) < 1e-9) return null;

  const solAmount = Math.abs(lamportDelta) / 1e9;
  if (solAmount < MIN_SOL_LEG) return null;

  const side: "BUY" | "SELL" = bestDelta > 0 ? "BUY" : "SELL";
  // A buy pays SOL out; a sell receives SOL. Anything else is not a swap.
  if (side === "BUY" && lamportDelta >= 0) return null;
  if (side === "SELL" && lamportDelta <= 0) return null;

  const tokenAmount = Math.abs(bestDelta);
  // Note: on a buy the lamport delta also covers ATA rent, so cost basis is
  // marginally overstated. That is conservative, never flattering.
  const priceSolPerToken = solAmount / tokenAmount;
  if (!Number.isFinite(priceSolPerToken) || priceSolPerToken <= 0) return null;

  const blockTime = typeof tx.blockTime === "number" ? tx.blockTime : null;
  if (blockTime === null) return null;

  return {
    wallet,
    mint: bestMint,
    side,
    signature: fallback.signature,
    slot: Number.isFinite(tx.slot) ? (tx.slot as number) : fallback.slot,
    blockTime,
    tokenAmount,
    solAmount,
    priceSolPerToken,
    feeLamports: Number.isFinite(meta.fee) ? (meta.fee as number) : null,
    fullExit: side === "SELL" && bestPost <= 1e-9,
  };
}
