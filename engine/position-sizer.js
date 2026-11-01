export class PositionSizer {
  calculate({
    portfolioValue,
    availableCash,
    allocationPercent,
    maxAllocationPercent = 1
  }) {
    const values = [
      portfolioValue,
      availableCash,
      allocationPercent,
      maxAllocationPercent
    ];

    if (
      !values.every(Number.isFinite) ||
      portfolioValue <= 0 ||
      availableCash < 0 ||
      allocationPercent <= 0 ||
      maxAllocationPercent <= 0
    ) {
      throw new Error("Invalid position-sizing inputs.");
    }

    const safePercent = Math.min(
      allocationPercent,
      maxAllocationPercent
    );

    const amountUSD = Math.min(
      portfolioValue * safePercent / 100,
      availableCash
    );

    return {
      amountUSD,
      allocationPercent: safePercent
    };
  }
}
