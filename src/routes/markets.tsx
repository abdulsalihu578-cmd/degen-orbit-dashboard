import { createFileRoute } from "@tanstack/react-router";
import { MarketOverview } from "@/components/dashboard";

export const Route = createFileRoute("/markets")({
  head: () => ({
    meta: [
      { title: "Markets — DEEJARH AI" },
      { name: "description", content: "DEEJARH AI Markets with simulated Solana memecoin data." },
      { property: "og:title", content: "Markets — DEEJARH AI" },
      { property: "og:description", content: "DEEJARH AI Markets with simulated Solana memecoin data." },
    ],
  }),
  component: () => <MarketOverview />,
});
