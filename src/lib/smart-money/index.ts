// Client-safe entry point for Phase 3. Every provider call runs on the server
// behind createServerFn, so no wallet key or provider credential reaches the
// browser. Paper trading only.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SmartMoneySnapshot } from "./types";

export type {
  SmartMoneySnapshot,
  TraderView,
  TradeView,
  OpportunityView,
  PerformanceView,
  WatchEntry,
  CreditView,
} from "./types";

const solanaAddress = z
  .string()
  .trim()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Invalid Solana address");

export const getSmartMoney = createServerFn({ method: "GET" }).handler(
  async (): Promise<SmartMoneySnapshot> => {
    const { loadSmartMoney } = await import("./service");
    return loadSmartMoney();
  },
);

export const addSmartMoneyWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        address: solanaAddress,
        label: z.string().trim().max(40).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<SmartMoneySnapshot> => {
    const { addWallet } = await import("./service");
    return addWallet(data.address, data.label ?? null);
  });

export const removeSmartMoneyWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: solanaAddress }).parse(input))
  .handler(async ({ data }): Promise<SmartMoneySnapshot> => {
    const { removeWallet } = await import("./service");
    return removeWallet(data.address);
  });
