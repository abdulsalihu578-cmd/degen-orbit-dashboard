import { useQuery } from "@tanstack/react-query";
import {
  getEngineFeed,
  getLiveMarket,
  getTokenDetail,
  type EngineCycleResult,
  type LiveMarketResult,
  type TokenDetailResult,
} from "@/lib/market-data";

const REFRESH_MS = 60_000;

// Live market data with demo fallback: a failed request leaves `data` undefined
// and the components keep rendering their demo tokens.
export function useLiveMarket() {
  return useQuery<LiveMarketResult>({
    queryKey: ["market", "live"],
    queryFn: () => getLiveMarket(),
    staleTime: 30_000,
    refetchInterval: REFRESH_MS,
    retry: 1,
  });
}

export function useTokenDetail(address: string | undefined) {
  return useQuery<TokenDetailResult>({
    queryKey: ["market", "token", address],
    queryFn: () => getTokenDetail({ data: address ?? "" }),
    enabled: Boolean(address),
    staleTime: 30_000,
    retry: 1,
  });
}

// Paper-trading engine decisions over the same live snapshot.
export function useEngineFeed() {
  return useQuery<EngineCycleResult>({
    queryKey: ["engine", "feed"],
    queryFn: () => getEngineFeed(),
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1,
  });
}
