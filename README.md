# token-radar-01

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/roserosie010820-pixel/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/roserosie010820-pixel/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

Built for the [token-radar-01 bounty](https://make.fun/bounty/token-radar-01) on make.fun.

## What it is

Token launch radar: reads a sealed DefiLlama snapshot, finds DeFi protocols with no token that are not wrapped/staked products of a traded one, and ranks them by implied launch value. The board covers 178 tokenless protocols, with a comparison view (pick 2–3 protocols side by side), a model sandbox (re-weight the model live), a momentum board, and risk flags. Default view sorts by a Farm-first score (0.5 value + 0.3 likelihood + 0.2 efficiency); rank stays by implied value.

## Run it

Requires Node 22.

```sh
node main.ts --input <snapshot.json|directory> --output <directory>
```

This writes `board.json`, `data.js`, `dashboard/`, `screenshots/`, and `dossier.json` to the output directory. Open `dashboard/index.html` in a browser to view the static dashboard (no framework, no network).
