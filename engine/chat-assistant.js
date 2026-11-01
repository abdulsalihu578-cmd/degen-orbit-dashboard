export class ChatAssistant {
  constructor(engine = null) {
    this.engine = engine;
    this.name = "DEEJARH AI";
    this.messages = [];
    this.maxMessages = 100;
  }

  setEngine(engine) {
    this.engine = engine;
  }

  chat(input) {
    if (typeof input !== "string" || !input.trim()) {
      return this.reply("Please enter a message.");
    }

    const message = input.trim();
    this.messages.push({
      role: "user",
      content: message,
      timestamp: new Date().toISOString()
    });

    const response = this.generateResponse(message);

    this.messages.push({
      role: "assistant",
      content: response,
      timestamp: new Date().toISOString()
    });

    if (this.messages.length > this.maxMessages) {
      this.messages = this.messages.slice(-this.maxMessages);
    }

    return response;
  }

  generateResponse(message) {
    const text = message.toLowerCase();

    if (/\b(hello|hi|hey|sup)\b/.test(text)) {
      return "Hey! I'm DEEJARH AI. I'm ready to help you understand Solana tokens, market signals and trading risks.";
    }

    if (text.includes("portfolio") || text.includes("balance")) {
      if (!this.engine) {
        return "The trading engine is not connected yet.";
      }

      const portfolio = this.engine.getPortfolio();

      return `Your paper-trading portfolio:\nCash: $${portfolio.cash.toFixed(2)}\nOpen positions: ${portfolio.openPositions}\nOpen value: $${portfolio.openValue.toFixed(2)}\nTotal equity: $${portfolio.totalEquity.toFixed(2)}`;
    }

    if (text.includes("stop") || text.includes("emergency")) {
      return "I can explain the emergency stop, but I won't activate trading controls through chat until they are securely connected and confirmed.";
    }

    if (text.includes("rug") || text.includes("scam")) {
      return "I check for warning signs such as sudden liquidity removal, concentrated holders, suspicious developer activity and unusual transfers. No detector can guarantee advance warning of a rug pull.";
    }

    if (text.includes("liquidity")) {
      return "Liquidity affects how easily a token can be bought or sold. I look for low liquidity, sudden liquidity drops and high estimated sell impact.";
    }

    if (text.includes("wallet")) {
      return "Wallet intelligence will help rank monitored wallets using verified trading history, realised performance and risk behaviour. Live wallet monitoring is not connected yet.";
    }

    if (text.includes("token")) {
      return "I can help evaluate token liquidity, trading volume, holder concentration, developer activity and market behaviour. Real blockchain data must be connected before making live assessments.";
    }

    if (text.includes("signal") || text.includes("buy") || text.includes("sell")) {
      return "I can explain the engine's entry and exit logic. Remember: a signal is not a guarantee of profit, and live trading is currently disabled.";
    }

    if (text.includes("help") || text.includes("what can you do")) {
      return "I can explain tokens, liquidity, wallets, risk warnings, trading signals and paper-trading performance. Ask me a question naturally.";
    }

    return "I'm DEEJARH AI. I understand basic commands about tokens, wallets, liquidity, risk and your paper portfolio. My conversational intelligence will improve when we connect an AI model.";
  }

  reply(message) {
    return message;
  }

  getConversation() {
    return [...this.messages];
  }

  clearConversation() {
    this.messages = [];
  }
}
