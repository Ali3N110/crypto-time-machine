# Decisions

Choices made while building, with the reason for each. The most accurate option won each time.

## Prices

1. **One date rule.** The price of a date is its UTC daily close. See [DATE_RULE.md](DATE_RULE.md).
2. **One main source per coin, never mixed.** Coin Metrics is the main source for every coin it covers well. DefiLlama is the main source for ten tokens that Coin Metrics lacks or covers badly: COQ, sAVAX, PNG, ARENA, BLACK, ALOT, YAK, XAVA, KET and the new LUNA. COQ exists in Coin Metrics, but its price there stayed flat for nine days, so it was moved.
3. **What happens when sources disagree.** A close that differs from the second source by 10 to 25 percent is kept and marked with a star. Above 25 percent it is left out as a gap, unless Coinbase backs the main source within 10 percent. The cause of such gaps is not always known, so nothing is replaced by the other source's number.
4. **Gaps stay gaps.** Nothing is filled or interpolated. A missing year gives no change figure for the next year.
5. **"If you bought" uses the last complete close, not the live price.** That makes a shared result repeatable. The live price appears only on today's card, with its time.
6. **All-time high means the highest daily close known on that date.** Prices inside a day can have been higher.
7. **Stored prices have seven significant digits.** The page shows four or more, so a tiny price never appears as zero.
8. **Early prices.** Where only one source covers the first months of a coin, the page says so. BTC before 28 April 2013 is the main case.

## Coins

1. **Matched by id, never by symbol.** Each coin has a Coin Metrics id and a CoinGecko id, checked by comparing the two whole histories. A wrong pair would show a large median gap. The largest median gap is under 1 percent.
2. **Left out for bad or stale data in 2026:** ICX, XEM, ARDR, SYS, RNDR, HT, WAVES, TECH, WOLF and HUSKY. BLUB was left out because the listed token is on Sui, not Avalanche.
3. **Late starts.** Some coins start later than their first listed price, because the first weeks were pre-launch or IOU prices, or came before a redenomination. Examples: SUN from 14 June 2021, KNC from 9 June 2021, BTTC from 27 January 2022.
4. **Migrations stay separate.** MATIC and POL, FTM and S, EOS and A, MKR and SKY, LUNC and the new LUNA are different tokens and are never joined. The old tokens are labelled.
5. **Excluded:** stablecoins, wrapped tokens, bridged copies and tokenized stocks. sAVAX is a staking token. It is in the Avalanche group with a label and out of the overall rankings.

## Dates and occasions

1. **Eid** uses the date announced in Saudi Arabia, from [R.H. van Gent, Utrecht University](https://webspace.science.uu.nl/~gent0113/islam/ummalqura_adjust.htm). Other countries can differ by a day. The table ends in 2026 and needs one new line each year once the date is announced.
2. **Nowruz** is 1 Farvardin in the official calendar of Iran. **Lunar New Year** comes from the Hong Kong Observatory tables.
3. **Oman National Day** was 18 November until 2024 and 20 November from 2025, after Royal Decree 15/2025.
4. **29 February** shows leap years only. A button adds 28 February for the other years, and the page says when it is on.
5. **On This Day** has only events whose date was found on the linked page by a script (`scripts/verify_events.py`). Halvings are checked against the block time. A day without a verified event stays empty. Some well-known events were left out because the source page could not be read by the script.
6. **Fear and Greed** values are used as published for their own UTC date.

## Statistics

1. Fewer than five years gives raw values and no median or typical pattern.
2. The number of years is next to every seasonal figure. Medians sit beside averages.
3. The page never calls a pattern a signal.
4. Rankings say that coins still tracked today are the survivors.

## Sources and terms

1. **Coin Metrics Community Data** is [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The project is non-commercial, has no ads, names the source, links the licence and says the data was reshaped.
2. **DefiLlama** is used through its open API. Its [terms](https://defillama.com/terms) limit republishing data, so only the ten series above and one latest price per coin are stored, and comparisons are stored only as statistics. No separate permission was asked for those ten series.
3. **alternative.me** asks for a source link beside the index, which is there.
4. **Coinbase Exchange** candles are used only to settle disagreements. They are not republished.
5. No coin logos are used.

## Working rules

1. The daily run publishes only when every hard check passes. Otherwise the last good data stays, `data/health.json` says what failed, and the page shows a stale notice.
2. The birthday card is worked out in the browser from coin files. It never requests a file named after the day, never stores the day and never changes the link.
3. Best game streaks are stored only in the visitor's browser.
