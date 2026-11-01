export class StrategyRegistry {
  constructor() {
    this.strategies = new Map();
  }

  register(name, strategy) {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof strategy !== "function"
    ) {
      throw new Error("Invalid strategy.");
    }

    this.strategies.set(name, strategy);
  }

  run(name, data) {
    const strategy = this.strategies.get(name);

    if (!strategy) {
      throw new Error("Strategy not found.");
    }

    return strategy(data);
  }

  list() {
    return [...this.strategies.keys()];
  }
}
