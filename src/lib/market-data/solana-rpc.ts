// Server-only Solana JSON-RPC adapter for basic SPL mint information.
// Only getAccountInfo is used: decimals, supply and mint/freeze authority.

import { cached, fetchJson, isSolanaAddress, readServerEnv } from "./http";

const TTL_MS = 60_000;

export type MintInfo = {
  address: string;
  decimals: number | null;
  supply: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isInitialized: boolean | null;
};

type MintAccountValue = {
  data?: {
    parsed?: {
      type?: string;
      info?: {
        decimals?: number;
        supply?: string;
        mintAuthority?: string | null;
        freezeAuthority?: string | null;
        isInitialized?: boolean;
      };
    };
  };
};

export function parseMintAccount(address: string, value: unknown): MintInfo | null {
  const parsed = (value as MintAccountValue | null)?.data?.parsed;
  if (!parsed || parsed.type !== "mint") return null;
  const info = parsed.info ?? {};
  return {
    address,
    decimals: typeof info.decimals === "number" ? info.decimals : null,
    supply: typeof info.supply === "string" ? info.supply : null,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    isInitialized: typeof info.isInitialized === "boolean" ? info.isInitialized : null,
  };
}

function rpcUrl(): string {
  return readServerEnv("SOLANA_RPC_URL") || "https://api.mainnet-beta.solana.com";
}

type RpcResponse = {
  result?: { value?: unknown };
  error?: { message?: string };
};

export async function fetchMintInfo(address: string): Promise<MintInfo | null> {
  if (!isSolanaAddress(address)) return null;
  return cached(`solana:mint:${address}`, TTL_MS, async () => {
    const data = await fetchJson<RpcResponse>(rpcUrl(), {
      key: "solana:rpc",
      limit: 100,
      windowMs: 60_000,
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [address, { encoding: "jsonParsed" }],
      }),
    });
    if (data.error) throw new Error(data.error.message || "Solana RPC error");
    return parseMintAccount(address, data.result?.value ?? null);
  });
}
