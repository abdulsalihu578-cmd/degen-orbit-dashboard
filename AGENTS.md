<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Token details use a dedicated on-demand dialog and dynamically import lightweight-charts inside a browser effect so chart rendering never enters SSR.
- Generate deterministic sample OHLCV in a pure module shared by charts and tests so timeframe calculations are independently verifiable.
- Evaluate rug-pull risk through one pure function over explicit simulated observations; scanner filters, badges and shared detail reports use that result to avoid divergent safety ratings.
- Trading-engine integration lives in src/lib/engine-api.ts (typed read-only REST contract, env-configured URL); UI shows DEMO DATA until the engine responds, and live trading stays hard-disabled.
- Live Solana market data lives in src/lib/market-data/ behind `createServerFn` (DexScreener + Solana JSON-RPC), with a TTL cache, request coalescing and rate limiting; the UI falls back to the demo tokens in src/lib/mock-data.ts and never fabricates holder, liquidity-lock or risk observations for live tokens.
