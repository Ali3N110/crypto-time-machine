# The date rule

**The price of a date is its UTC daily close: the price at 24:00 UTC, when that date ends.** The page, the share cards, the games and every table use this rule. Today has no close yet, so it shows the latest price with its own time.

## Why this needed proof

Sources stamp days differently. Reading one of them wrong would move every price by one day.

| Source | What a row dated D holds | How it maps to the rule |
| --- | --- | --- |
| Coin Metrics `PriceUSD` | The price as of the end of day D in UTC. It is a reference rate, a weighted average over the 61 minutes around that moment, across several markets | Row D is the close of D |
| Coinbase daily candle | The candle that opens at 00:00 UTC on D. `close` is the last trade of D | Candle D, field `close` |
| DefiLlama point at 00:00 UTC on D | The price at the start of D | The close of D is the point at 00:00 UTC on **D + 1** |

Coin Metrics says so in its [price metric page](https://kb.talostrading.com/coinmetrics/network-data/network-data-overview/market/price) and its [prices methodology](https://kb.talostrading.com/coinmetrics/coin-metrics-prices/methodologies/coin-metrics-prices-methodology).

## The test on volatile days

On a calm day an error of one day is hard to see. On a crash day it is obvious. The last column is what the page would show if every date were one day off.

| Coin | Date | Coin Metrics | Coinbase close | DefiLlama, 00:00 on D + 1 | Coin Metrics, day before |
| --- | --- | ---: | ---: | ---: | ---: |
| BTC | 2020-03-12 | 4,959.31 | 4,857.10 | 5,154.34 | 7,939.34 |
| BTC | 2021-05-19 | 37,642.52 | 36,731.75 | 38,040.94 | 42,789.81 |
| BTC | 2021-12-04 | 49,159.74 | 49,241.12 | 49,161.99 | 53,671.62 |
| BTC | 2021-12-24 | 50,783.83 | 50,851.38 | 50,888.72 | 50,712.97 |
| BTC | 2022-06-13 | 22,316.26 | 22,460.97 | 22,525.77 | 26,830.28 |
| BTC | 2022-11-09 | 15,758.29 | 15,891.96 | 15,920.79 | 18,520.97 |
| BTC | 2024-08-05 | 54,343.63 | 54,029.12 | 54,046.00 | 58,306.26 |
| BTC | 2025-10-10 | 113,754.85 | 112,980.28 | 113,109.36 | 121,603.33 |
| AVAX | 2021-12-04 | 92.61 | 93.08 | 92.36 | 107.82 |
| AVAX | 2022-06-13 | 15.70 | 16.09 | 16.03 | 17.57 |
| AVAX | 2022-11-09 | 12.82 | 12.88 | 12.94 | 15.97 |
| AVAX | 2024-08-05 | 19.62 | 19.55 | 19.53 | 21.29 |
| AVAX | 2025-10-10 | 21.31 | 20.75 | 20.88 | 28.37 |

The three sources agree on the same date and disagree with the day before. On crash days they can still differ by up to about 4 percent, because one is an average over an hour and another is a single trade.

## The test on everything

The same comparison runs over the full history of every coin that has a second source. Each series is matched to the second one as it is, one day early and one day late. Every coin fits best with no shift. Per-coin numbers are in [`data/validation.json`](../data/validation.json) under `full_audit`. The daily run repeats a smaller version on the newest close.
