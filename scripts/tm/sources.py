"""Price sources. Every function returns {ISO date: price}, where the date D always means
"the price at the end of day D in UTC" (the UTC daily close). See docs/DATE_RULE.md for the proof.

  Coin Metrics  PriceUSD, row stamped D            -> close of D (documented: "as of the end of the day in UTC")
  DefiLlama     point at 00:00 UTC on D+1          -> close of D (so the stamp is moved back one day)
  Coinbase      daily candle whose bucket starts D -> its close is the last trade of D
"""
import datetime as dt

from .net import get_json

CM = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
LLAMA = "https://coins.llama.fi"
CB = "https://api.exchange.coinbase.com"
DAY = 86400
LLAMA_MAX_OFFSET = 1800  # a DefiLlama point must sit within 30 minutes of 00:00 UTC, otherwise the day is a gap


def iso(d):
    return d.isoformat()


def day_ts(s):
    return int(dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc).timestamp())


def ts_day(t):
    return dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()


def add(s, n):
    return (dt.date.fromisoformat(s) + dt.timedelta(n)).isoformat()


def coinmetrics(ids, start=None, end=None):
    """{cm id: {date: price}} for many assets in one paged query."""
    out = {i: {} for i in ids}
    url = f"{CM}?assets={','.join(ids)}&metrics=PriceUSD&frequency=1d&page_size=10000&paging_from=start"
    if start:
        url += f"&start_time={start}"
    if end:
        url += f"&end_time={end}"
    while url:
        j = get_json(url)
        for r in j["data"]:
            if r.get("PriceUSD") is None:
                continue
            d = r["time"][:10]
            if not r["time"].startswith(d + "T00:00:00"):
                raise ValueError(f"unexpected Coin Metrics stamp {r['time']}")
            if d in out[r["asset"]]:
                raise ValueError(f"duplicate Coin Metrics row {r['asset']} {d}")
            out[r["asset"]][d] = float(r["PriceUSD"])
        url = j.get("next_page_url")
    return out


def llama_first(cg):
    k = "coingecko:" + cg
    c = get_json(f"{LLAMA}/prices/first/{k}")["coins"].get(k)
    return ts_day(c["timestamp"]) if c else None


def llama_daily(cg, first, last, off=LLAMA_MAX_OFFSET, prefix="coingecko:"):
    """Closes for first..last. The close of D is read from the point nearest 00:00 UTC on D+1."""
    k, out = prefix + cg, {}
    t, stop = day_ts(add(first, 1)), day_ts(add(last, 1))
    while t <= stop:
        span = min(500, (stop - t) // DAY + 1)
        j = get_json(f"{LLAMA}/chart/{k}?start={t}&span={span}&period=1d&searchWidth=1h")
        for p in j["coins"].get(k, {}).get("prices", []):
            mid = round(p["timestamp"] / DAY) * DAY
            if abs(p["timestamp"] - mid) <= off:
                d = ts_day(mid - DAY)
                if first <= d <= last:
                    out[d] = float(p["price"])
        t += span * DAY
    return out


def llama_current(cgs):
    out = {}
    for i in range(0, len(cgs), 60):
        ks = ",".join("coingecko:" + c for c in cgs[i:i + 60])
        for k, v in get_json(f"{LLAMA}/prices/current/{ks}")["coins"].items():
            out[k.split(":", 1)[1]] = {"p": float(v["price"]), "t": int(v["timestamp"])}
    return out


def coinbase_daily(product, first, last):
    out, a = {}, first
    while a <= last:
        b = min(add(a, 299), last)
        for r in get_json(f"{CB}/products/{product}/candles?granularity=86400&start={a}&end={b}"):
            if r[0] % DAY:
                raise ValueError("Coinbase candle does not start at 00:00 UTC")
            out[ts_day(r[0])] = float(r[4])
        a = add(b, 1)
    return out


def fear_greed():
    out = {}
    for r in get_json("https://api.alternative.me/fng/?limit=0")["data"]:
        out[ts_day(int(r["timestamp"]))] = int(r["value"])
    return out
