import { createFileRoute } from "@tanstack/react-router";
import { MarketOverview, PortfolioOverview, TokenScanner } from "@/components/dashboard";
import { EngineStatusPanel } from "@/components/engine-panels";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "DEEJARH AI — Solana Memecoin Intelligence" },
      { name: "description", content: "Private Solana memecoin intelligence dashboard: portfolio, market and AI token scanner." },
      { property: "og:title", content: "DEEJARH AI — Solana Memecoin Intelligence" },
      { property: "og:description", content: "Private Solana memecoin intelligence dashboard: portfolio, market and AI token scanner." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <PortfolioOverview />
      <MarketOverview />
      <EngineStatusPanel />
      <TokenScanner className="lg:col-span-2" />
    </div>
  );
}
