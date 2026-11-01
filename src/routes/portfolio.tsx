import { createFileRoute } from "@tanstack/react-router";
import { PortfolioOverview } from "@/components/dashboard";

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
  component: () => <PortfolioOverview />,
});
