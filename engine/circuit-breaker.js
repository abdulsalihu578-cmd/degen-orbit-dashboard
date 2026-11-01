export class CircuitBreaker {
  constructor(maxFailures = 5, resetTimeMs = 30000) {
    this.maxFailures = maxFailures;
    this.resetTimeMs = resetTimeMs;
    this.failures = 0;
    this.openedAt = null;
  }

  canProceed() {
    if (this.openedAt === null) return true;

    if (Date.now() - this.openedAt >= this.resetTimeMs) {
      this.failures = 0;
      this.openedAt = null;
      return true;
    }

    return false;
  }

  recordSuccess() {
    this.failures = 0;
    this.openedAt = null;
  }

  recordFailure() {
    this.failures++;

    if (this.failures >= this.maxFailures) {
      this.openedAt = Date.now();
    }
  }

  reset() {
    this.failures = 0;
    this.openedAt = null;
  }
}
