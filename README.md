# Same Day, Every Year: The Crypto Time Machine

Pick a coin, turn the wheel to a calendar day, and see its price on that day in every year.

**Live page: https://ali3n110.github.io/crypto-time-machine/**

![AVAX on today's date in every year](cards/avax-today.png)

## What it does

- 228 coins, including an Avalanche group of 15 tokens
- Price on the chosen day in every year, change on the year before, distance from the high at that time
- What $100 bought on that day in each year was worth at the last close
- Up to four coins compared from the same start year
- The 30, 90 or 365 days that followed, for every year
- A 366-day heatmap, a leaderboard, sourced events, the Fear and Greed Index
- Occasions with moving dates: Nowruz, Eid, Lunar New Year, Thanksgiving, Black Friday
- Prices in USD, BTC, ETH or AVAX
- Two small games and a 1600x900 share card

## How the numbers are made

Every price is the UTC daily close of the date shown. The proof is in [docs/DATE_RULE.md](docs/DATE_RULE.md) and the choices are in [docs/DECISIONS.md](docs/DECISIONS.md).

| File | Content |
| --- | --- |
| `data/registry.json` | Name, symbol, source ids, first date, status, migrations and notes for each coin |
| `data/coins/{id}.json` | Daily closes from `start`, `null` for a gap. `f` marks days where sources differ by 10 to 25 percent, `w` marks days left out |
| `data/validation.json` | Tolerances, hard checks, comparison with a second source for each coin, on-chain checks, independent recompute |
| `data/health.json` | Result of the last run |

A GitHub Action runs after each UTC close. It adds the new close, checks the last week again, compares a random sample with a second source, opens the page in a browser and commits only if something changed. If a hard check fails, the last good data stays live and the page says it is stale.

## Limits

- Past prices only. A pattern over a few years is not a forecast.
- Coins that are still tracked today are the survivors, so rankings look better than the real past.
- Early prices come from thin markets. The page marks periods with a single source.
- Results leave out fees, taxes and staking rewards.

## Run it

```
python -m http.server 8000                 # then open http://localhost:8000
python scripts/build_data.py               # daily update
python scripts/build_data.py --full        # download and audit everything
python scripts/recompute.py --n 300        # repeat the page's maths with separate code
python -m unittest tests.test_build
node --test tests/core.test.mjs
python scripts/render.py check cards       # needs Chrome
```

Python 3.10 or later with no packages. The page has no framework and no build step.

## Sources and licence

Prices: [Coin Metrics Community Data](https://coinmetrics.io/community-network-data/), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), reshaped into one file per coin. Ten tokens, latest prices and cross-checks: [DefiLlama](https://defillama.com/). Extra cross-check: Coinbase Exchange. Index: [alternative.me Fear and Greed](https://alternative.me/crypto/fear-and-greed-index/).

The code is under the MIT licence. The data is not: it keeps the terms of its sources and is for non-commercial use. Font: Archivo, SIL Open Font License.

Independent project by [@0x_Ali3N](https://x.com/0x_Ali3N). Historical data, not financial advice.
