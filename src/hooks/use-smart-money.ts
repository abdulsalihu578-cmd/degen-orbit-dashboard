import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addSmartMoneyWallet,
  getSmartMoney,
  removeSmartMoneyWallet,
  type SmartMoneySnapshot,
} from "@/lib/smart-money";

const QUERY_KEY = ["smart-money"] as const;

// Live smart-money snapshot with DEMO fallback. A failed request leaves the
// page rendering the last snapshot it had.
export function useSmartMoney() {
  return useQuery<SmartMoneySnapshot>({
    queryKey: QUERY_KEY,
    queryFn: () => getSmartMoney(),
    staleTime: 20_000,
    refetchInterval: 30_000,
    retry: 1,
  });
}

export function useAddSmartMoneyWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string; label?: string }) =>
      addSmartMoneyWallet({ data: input }),
    onSuccess: (snapshot) => queryClient.setQueryData(QUERY_KEY, snapshot),
  });
}

export function useRemoveSmartMoneyWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string }) => removeSmartMoneyWallet({ data: input }),
    onSuccess: (snapshot) => queryClient.setQueryData(QUERY_KEY, snapshot),
  });
}
