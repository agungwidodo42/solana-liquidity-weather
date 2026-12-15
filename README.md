# Solana Liquidity Weather

A daily market report generator for Solana's long tail. It reads live pool data, classifies the liquidity regime as a weather label (Storm → Heatwave), profiles pool age cohorts and DEX volume share, and writes the shareable story: a PNG share card, an X thread, and newsletter-ready markdown — with every number traceable to the data behind it.

Built for the Superteam × CoinGecko **Long Tail** hackathon, **Analytics, Data & Media** track. This is a new, separate project from TailGuard Agent (Trading track): TailGuard screens individual pools for safety; Liquidity Weather reads the whole sampled market and produces media.

**Live app:** https://agungwidodo42.github.io/solana-liquidity-weather/ · **Repo:** https://github.com/agungwidodo42/solana-liquidity-weather · **Demo:** https://x.com/agungwidodo42/status/2131673565393268852

## Run it

Static site, no build step:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Or deploy the folder to GitHub Pages as-is. Tests: `node --test`.

## How CoinGecko API is used

- **Default live mode (no key):** CoinGecko's public GeckoTerminal API — Solana `trending_pools`, `new_pools` and top `pools` feeds with `include=base_token,quote_token,dex`. Reserves, 24h volume, price change, FDV, pool creation time and buy/sell transaction counts drive every metric.
- **Optional Pro mode:** a visitor-supplied CoinGecko Pro/Analyst key (validated via `/ping`, kept only in tab session storage, never embedded or committed) adds the onchain **megafilter** feed sorted by 24h volume.
- Data is attributed as "Data by CoinGecko" in the UI, report text and share card.

## How Solana is used

All data is Solana onchain DEX pool data: reserves, volume, transactions and pool age across Solana venues. The age-cohort profile and DEX share are computed from live Solana pools only.

## Deep-dive views

- **Volume windows chart** — where in the last 24h volume actually happened. Segments (last 1h / 1–6h ago / 6–24h ago) are derived by subtracting the API's cumulative 1h/6h/24h windows inside the current snapshot and labelled as such; this is never presented as a historical time series.
- **Median price move by window** — diverging 5m → 24h staircase showing whether momentum is broadening or fading.
- **Age-cohort chart + table** — volume share and depth by pool age.
- **DEX deep-dive table** — per-venue volume/reserve share, pool count, median reserve, turnover, top-pool concentration, green share, buy pressure and fresh-volume share.
- **Pool explorer** — Trending / New / Top feed tabs, search (token, DEX, address), DEX filter, reserve floor, and sorting by volume, reserve, gainers/losers, turnover or newest.
- **Pool detail panel** — click any pool (explorer, movers or hottest) for price, 1h/6h/24h change, reserve, volumes, turnover, age, FDV, buy/sell pressure and a GeckoTerminal link.
- **Weather history** — one score snapshot per day stored only in the visitor's browser (`localStorage`), with a trend chart and score delta vs the previous visit. Day 1 starts the record; nothing is backfilled or invented.

## Method (transparent, no black box)

Weather score 0–100 = breadth (% pools green, 30) + median 24h momentum (20) + turnover volume/reserves (20) + buy pressure (15) + freshness balance (share of volume from pools <24h old vs a 35% sweet spot, 15). Labels: Storm <30, Choppy <45, Fair <60, Sunny <75, Heatwave ≥75. Pools are a sampled view (trending + new + top), not the whole chain, and the report says so. Not financial advice.

## Screenshots

Live-data snapshot captured 12 Dec 2026 (Sunny, 73/100, 56 sampled pools). Numbers move with the market; open the live app for today's report.

![Headline insight and weather score](screenshots/01-headline-weather.png)

![Volume windows, median momentum and age-cohort charts](screenshots/02-volume-momentum-charts.png)

![DEX deep-dive venue comparison](screenshots/03-dex-deep-dive.png)

![Pool explorer with search, filters and sorting](screenshots/04-pool-explorer.png)

## License

MIT
