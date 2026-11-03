import { createFileRoute } from "@tanstack/react-router";
import { PortfolioOverview } from "@/components/dashboard";
import { EngineStatusPanel } from "@/components/engine-panels";

export const Route = createFileRoute("/portfolio")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Portfolio — DEEJARH AI" },
      { name: "description", content: "DEEJARH AI Portfolio with simulated Solana memecoin data." },
      { property: "og:title", content: "Portfolio — DEEJARH AI" },
      { property: "og:description", content: "DEEJARH AI Portfolio with simulated Solana memecoin data." },
    ],
  }),
  component: () => <div className="grid gap-4 lg:grid-cols-2"><PortfolioOverview /><EngineStatusPanel /></div>,
});
