// Phase 3 copy decisions. Pure: the caller gathers every observation and the
// two functions below decide, in a fixed order, whether DEEJARH acts.
//
// A tracked trader's trade is an input, never an instruction. Every gate must
// pass before a paper position is opened, and every rejection keeps its reason
// code so the dashboard can explain itself.

const finite = (value) => typeof value === "number" && Number.isFinite(value);

export const DEFAULT_DECISION_LIMITS = {
  minTraderScore: 55,
  minTraderConfidence: 0.6,
  maxEntryLagSeconds: 90,
  maxEntryDriftPercent: 25,
  maxEstimatedRoundTripCostPercent: 8,
};

function gate(code, passed, detail = null) {
  return { code, passed, detail };
}

export function evaluateBuy(
  {
    trader = null,
    wash = null,
    investigation = null,
    signal = null,
    risk = null,
    position = null,
  } = {},
  limits = {},
) {
  const options = { ...DEFAULT_DECISION_LIMITS, ...limits };
  const gates = [];

  const traderReady =
    trader?.status === "EVALUATED" &&
    finite(trader.score) &&
    trader.score >= options.minTraderScore &&
    finite(trader.confidence) &&
    trader.confidence >= options.minTraderConfidence;

  gates.push(
    gate(
      "TRADER_RANKED",
      traderReady,
      traderReady
        ? null
        : trader?.status === "EVALUATED"
          ? `Trader score ${trader.score} / confidence ${trader.confidence} is below the follow floor.`
          : "Trader has insufficient verified history.",
    ),
  );

  // Fail closed: without a wash-trading assessment we cannot call the wallet clean.
  const notSuspected = wash ? wash.suspected !== true : false;
  gates.push(
    gate(
      "TRADER_NOT_SUSPECTED",
      notSuspected,
      notSuspected
        ? null
        : wash
          ? `Wash/cluster suspicion ${Math.round((wash.confidence ?? 0) * 100)}%.`
          : "No wash-trading assessment available.",
    ),
  );

  gates.push(
    gate(
      "DATA_FRESH",
      investigation?.fresh === true,
      investigation?.fresh === true
        ? null
        : (investigation?.freshReason ?? "Market data is stale or missing."),
    ),
  );

  const safety = investigation?.safety;
  gates.push(
    gate(
      "TOKEN_SAFETY",
      safety?.ok === true,
      safety?.ok === true
        ? null
        : (safety?.blockers ?? [{ code: "TOKEN_UNVERIFIED" }]).map((b) => b.code).join(", "),
    ),
  );

  const lag = investigation?.entry?.lagSeconds;
  const drift = investigation?.entry?.driftPercent;
  const onTime =
    finite(lag) &&
    lag <= options.maxEntryLagSeconds &&
    finite(drift) &&
    drift <= options.maxEntryDriftPercent;
  gates.push(
    gate(
      "NOT_TOO_LATE",
      onTime,
      onTime
        ? null
        : finite(lag) && lag > options.maxEntryLagSeconds
          ? `Entry is ${Math.round(lag)}s behind the trader.`
          : finite(drift) && drift > options.maxEntryDriftPercent
            ? `Price already moved ${drift.toFixed(1)}% since the trader bought.`
            : "Entry timing could not be verified.",
    ),
  );

  gates.push(
    gate(
      "OWN_SIGNAL",
      signal?.signal === "PAPER_BUY_CANDIDATE",
      signal?.signal === "PAPER_BUY_CANDIDATE"
        ? null
        : (signal?.reason ?? "DEEJARH signal is not a buy."),
    ),
  );

  gates.push(
    gate(
      "RISK_APPROVED",
      risk?.approved === true,
      risk?.approved === true ? null : (risk?.reasons ?? ["Risk check unavailable."]).join(" "),
    ),
  );

  const noDuplicate = position?.hasOpen !== true && position?.cooldownActive !== true;
  gates.push(
    gate(
      "NO_DUPLICATE",
      noDuplicate,
      noDuplicate
        ? null
        : position?.hasOpen
          ? "A position for this token is already open."
          : "Token is in its post-exit cooldown.",
    ),
  );

  const cost = investigation?.entry?.roundTripCostPercent;
  const costOk = finite(cost) && cost <= options.maxEstimatedRoundTripCostPercent;
  gates.push(
    gate(
      "COST_BUDGET",
      costOk,
      costOk
        ? null
        : finite(cost)
          ? `Estimated round-trip cost ${cost.toFixed(1)}% exceeds the budget.`
          : "Round-trip cost could not be estimated.",
    ),
  );

  const reasons = gates.filter((g) => !g.passed).map((g) => g.code);

  return {
    action: reasons.length === 0 ? "BUY" : "SKIP",
    reasons,
    gates,
  };
}

// Independent exit decision. A tracked trader's sell only escalates a position
// we already hold; the exit rules below stay the authority.
export function evaluateSell({ position = null, exit = null, traderExit = null } = {}) {
  if (!position) {
    return { action: "NONE", reason: "NO_POSITION", reasons: ["NO_POSITION"] };
  }

  if (!exit) {
    return { action: "HOLD", reason: "NO_EXIT_DATA", reasons: ["NO_EXIT_DATA"] };
  }

  if (exit.action === "BLOCKED") {
    return {
      action: "EMERGENCY_CLOSE",
      reason: "SELLABILITY_UNVERIFIED",
      reasons: ["SELLABILITY_UNVERIFIED"],
    };
  }

  if (exit.action === "SELL_SIGNAL") {
    return { action: "CLOSE", reason: exit.reason ?? "EXIT_RULE", reasons: ["EXIT_RULE"] };
  }

  if (exit.action === "SELL_REVIEW") {
    return {
      action: "EMERGENCY_CLOSE",
      reason: exit.reason ?? "LIQUIDITY_EVENT",
      reasons: ["LIQUIDITY_EVENT"],
    };
  }

  if (traderExit?.seen === true) {
    const profit = finite(position.profitPercent) ? position.profitPercent : null;
    if (profit !== null && profit > 0) {
      return {
        action: "CLOSE",
        reason: "TRADER_EXITED_IN_PROFIT",
        reasons: ["TRADER_EXITED_IN_PROFIT"],
      };
    }
    if (
      traderExit.fullExit === true &&
      finite(traderExit.liquidityDropPercent) &&
      traderExit.liquidityDropPercent >= 10
    ) {
      return {
        action: "CLOSE",
        reason: "TRADER_FULL_EXIT_LIQUIDITY",
        reasons: ["TRADER_FULL_EXIT_LIQUIDITY"],
      };
    }
    return { action: "HOLD", reason: "TRADER_EXIT_IGNORED", reasons: ["TRADER_EXIT_IGNORED"] };
  }

  return { action: "HOLD", reason: exit.reason ?? "HOLD", reasons: ["HOLD"] };
}
