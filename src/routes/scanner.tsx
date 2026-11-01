import { createFileRoute } from "@tanstack/react-router";
import { TokenScanner } from "@/components/dashboard";

export const Route = createFileRoute("/scanner")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Token Scanner — DEEJARH AI" },
      { name: "description", content: "DEEJARH AI Token Scanner with simulated Solana memecoin data." },
      { property: "og:title", content: "Token Scanner — DEEJARH AI" },
      { property: "og:description", content: "DEEJARH AI Token Scanner with simulated Solana memecoin data." },
    ],
  }),
  component: () => <TokenScanner />,
});
