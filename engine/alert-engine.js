export class AlertEngine {
  constructor() {
    this.alerts = [];
    this.nextId = 1;
  }

  createAlert(type, message, severity = "WARNING") {
    const validSeverities = ["INFO", "WARNING", "CRITICAL"];

    if (
      typeof type !== "string" ||
      typeof message !== "string" ||
      !type.trim() ||
      !message.trim() ||
      !validSeverities.includes(severity)
    ) {
      throw new Error("Invalid alert details.");
    }

    const alert = {
      id: this.nextId++,
      type,
      message,
      severity,
      timestamp: new Date().toISOString(),
      acknowledged: false
    };

    this.alerts.push(alert);
    return alert;
  }

  getAlerts() {
    return [...this.alerts];
  }

  acknowledgeAlert(id) {
    const alert = this.alerts.find(item => item.id === id);

    if (!alert) {
      throw new Error("Alert not found.");
    }

    alert.acknowledged = true;
    return alert;
  }

  clearAlerts() {
    this.alerts = [];
    this.nextId = 1;
  }
}
