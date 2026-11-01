export class WalletRanker {
  rankWallet(wallet) {
    if (!wallet || typeof wallet !== "object") {
      throw new Error("Invalid wallet data.");
    }

    const {
      address,
      totalTrades,
      winningTrades,
      totalProfitUSD,
      averageReturnPercent,
      maxDrawdownPercent
    } = wallet;

    if (
      !address ||
      !Number.isInteger(totalTrades) ||
      totalTrades < 20 ||
      !Number.isInteger(winningTrades) ||
      winningTrades < 0 ||
      winningTrades > totalTrades ||
      !Number.isFinite(totalProfitUSD) ||
      !Number.isFinite(averageReturnPercent) ||
      !Number.isFinite(maxDrawdownPercent)
    ) {
      return {
        address: address || null,
        status: "INSUFFICIENT_DATA",
        score: null
      };
    }

    const winRate = winningTrades / totalTrades * 100;

    const score = Math.max(0, Math.min(100,
      winRate * 0.4 +
      Math.max(0, averageReturnPercent) * 0.3 -
      maxDrawdownPercent * 0.2 +
      Math.min(totalTrades, 100) * 0.1
    ));

    return {
      address,
      totalTrades,
      winRate: Number(winRate.toFixed(2)),
      totalProfitUSD,
      score: Number(score.toFixed(2)),
      status: "EVALUATED"
    };
  }
}
