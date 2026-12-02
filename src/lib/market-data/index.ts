// Client-safe entry point: server functions only, so every external request
// (DexScreener, Solana RPC) runs on the server.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  loadLiveMarket,
  loadTokenDetail,
  type LiveMarketResult,
  type TokenDetailResult,
} from "./server";

export type { LiveMarketResult, TokenDetailResult };
export type { MarketSummary } from "./dexscreener";
export type { MintInfo } from "./solana-rpc";

const mintAddress = z
  .string()
  .trim()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Invalid Solana mint address");

export const getLiveMarket = createServerFn({ method: "GET" }).handler(
  async (): Promise<LiveMarketResult> => loadLiveMarket(),
);

export const getTokenDetail = createServerFn({ method: "GET" })
  .validator((address: unknown) => mintAddress.parse(address))
  .handler(async ({ data }): Promise<TokenDetailResult> => loadTokenDetail(data));
