export class TradeHistory {
  constructor() {
    this.records = [];
    this.nextId = 1;
  }

  add(record) {
    if (
      !record ||
      typeof record.token !== "string" ||
      typeof record.action !== "string" ||
      !Number.isFinite(record.price) ||
      !Number.isFinite(record.amountUSD) ||
      record.price <= 0 ||
      record.amountUSD <= 0
    ) {
      throw new Error("Invalid trade-history record.");
    }

    const entry = {
      id: this.nextId++,
      token: record.token,
      action: record.action,
      price: record.price,
      amountUSD: record.amountUSD,
      timestamp: new Date().toISOString()
    };

    this.records.push(entry);
    return entry;
  }

  getAll() {
    return [...this.records];
  }

  getByToken(token) {
    return this.records.filter(record => record.token === token);
  }

  clear() {
    this.records = [];
    this.nextId = 1;
  }
}
