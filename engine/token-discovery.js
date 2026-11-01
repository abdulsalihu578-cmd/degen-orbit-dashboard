export class TokenDiscovery {
  constructor() {
    this.seenTokens = new Set();
  }

  processToken(token) {
    if (!token || typeof token !== "object") {
      return { status: "REJECTED", reason: "Invalid token data." };
    }

    const {
      address,
      launchTime,
      liquidityUSD,
      volume5mUSD
    } = token;

    if (
      typeof address !== "string" ||
      !Number.isFinite(launchTime) ||
      !Number.isFinite(liquidityUSD) ||
      !Number.isFinite(volume5mUSD)
    ) {
      return { status: "UNVERIFIED", reason: "Missing token data." };
    }

    if (this.seenTokens.has(address)) {
      return { status: "DUPLICATE", reason: "Token already detected." };
    }

    this.seenTokens.add(address);

    const ageMinutes = (Date.now() - launchTime) / 60000;

    if (ageMinutes < 0) {
      return { status: "UNVERIFIED", reason: "Invalid launch time." };
    }

    if (ageMinutes > 60) {
      return { status: "TOO_OLD", ageMinutes };
    }

    if (liquidityUSD < 10000) {
      return { status: "LOW_LIQUIDITY", ageMinutes };
    }

    return {
      status: "NEW_TOKEN_CANDIDATE",
      address,
      ageMinutes: Number(ageMinutes.toFixed(2)),
      liquidityUSD,
      volume5mUSD
    };
  }
}
