export class EngineStatus {
  constructor() {
    this.status = "INITIALIZING";
    this.lastUpdate = new Date().toISOString();
    this.errors = [];
  }

  setStatus(status) {
    this.status = status;
    this.lastUpdate = new Date().toISOString();
  }

  recordError(error) {
    this.errors.push({
      message: String(error),
      timestamp: new Date().toISOString()
    });
  }

  getStatus() {
    return {
      status: this.status,
      lastUpdate: this.lastUpdate,
      errorCount: this.errors.length,
      recentErrors: this.errors.slice(-5)
    };
  }
}
