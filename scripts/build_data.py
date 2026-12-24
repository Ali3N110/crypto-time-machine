"""Build the site data.

  python scripts/build_data.py --full      download every history again, audit every date against a second source
  python scripts/build_data.py             daily update: add the newest closes, re-check the last week, audit a random sample

Exit codes: 0 published, 2 a hard check failed (nothing but health.json is changed), 3 the source has no close yet.
Rules (see docs/DECISIONS.md):
  * the price of day D is the UTC daily close of D, from ONE primary source per coin
  * a day is WITHHELD (shown as a gap) when the second source differs by more than 25 percent and a third does not back the first
  * a day is FLAGGED when they differ by 10 to 25 percent
  * nothing is ever filled, interpolated or replaced by another source
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import json
import math
import os
import random
import statistics as st
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tm import sources as S  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
FLAG, HOLD = math.log(1.10), math.log(1.25)
REF = {  # Coin Metrics values noted by hand on 24 December 2026, used only as a sanity check
    "btc": {"2017": 14026.3, "2018": 4040.05, "2021": 50783.8, "2022": 16837.6, "2023": 43097.8, "2024": 98637.7, "2025": 87625.7},
    "avax": {"2020": 3.09566, "2021": 114.825, "2022": 11.6693, "2023": 47.8024, "2024": 41.1989, "2025": 12.1038}}


def sig(x, n=7):
    return float(f"{x:.{n}g}")


def gap(a, b):
    return abs(math.log(a / b))


def dump(path, obj, **kw):
    path = os.path.join(DATA, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    text = json.dumps(obj, separators=(",", ":"), ensure_ascii=False, **kw) if "indent" not in kw else json.dumps(obj, ensure_ascii=False, **kw)
    old = open(path, encoding="utf8").read() if os.path.exists(path) else None
    if old != text + "\n":
        with open(path, "w", encoding="utf8", newline="\n") as f:
            f.write(text + "\n")


def load(path):
    with open(os.path.join(DATA, path), encoding="utf8") as f:
        return json.load(f)


def seeds():
    ov = json.load(open(os.path.join(ROOT, "scripts/overrides.json")))
    out = []
    for line in open(os.path.join(ROOT, "scripts/seed_coins.txt")):
        if line.strip() and line[0] != "#":
            i, src, sid, cg, group = line.split()
            out.append({"id": i, "src": src, "srcId": sid, "cg": cg, "group": group, **ov.get(i, {})})
    return out


def judge(p, second, third):
    """'ok', 'flag' or 'hold' for one price."""
    if not second:
        return "single"
    e = gap(p, second)
    if e <= FLAG or (third and gap(p, third) <= FLAG):
        return "ok"
    return "hold" if e > HOLD else "flag"


def pack(cid, raw, second, third, end):
    """Column file for one coin from {date: price}."""
    ds = [d for d in sorted(raw) if raw[d] > 0]
    start = ds[0]
    n = (dt.date.fromisoformat(end) - dt.date.fromisoformat(start)).days + 1
    p, flagged, held = [], [], []
    for k in range(n):
        d = S.add(start, k)
        v = raw.get(d)
        if v is None or v <= 0:
            p.append(None)
            continue
        j = judge(v, second.get(d), third.get(d))
        if j == "hold":
            held.append(k)
            p.append(None)
        else:
            p.append(sig(v))
            if j == "flag":
                flagged.append(k)
    while p and p[0] is None:  # a history starts at its first usable close
        p.pop(0)
        start = S.add(start, 1)
        held, flagged = [h - 1 for h in held if h > 0], [f - 1 for f in flagged if f > 0]
    out = {"id": cid, "start": start, "p": p}
    if flagged:
        out["f"] = flagged
    if held:
        out["w"] = held
    return out


def series(f):
    return {S.add(f["start"], k): v for k, v in enumerate(f["p"]) if v is not None}


def names():
    j = S.get_json("https://community-api.coinmetrics.io/v4/reference-data/assets?page_size=10000")
    return {a["asset"]: a["full_name"] for a in j["data"]}


# ------------------------------------------------------------------ full build
def full(L, cache):
    seed = seeds()
    cm_ids = [s["srcId"] for s in seed if s["src"] == "cm"]
    cp = os.path.join(cache, "raw.json") if cache else None
    if cp and os.path.exists(cp):
        raw = json.load(open(cp))
    else:
        raw = {"cm": {}, "ll": {}, "cb": {}}
        with cf.ThreadPoolExecutor(5) as ex:
            for r in ex.map(S.coinmetrics, [cm_ids[i::5] for i in range(5)]):
                raw["cm"].update(r)

        def ll(cg):
            f = S.llama_first(cg)
            return cg, S.llama_daily(cg, f, L) if f else {}
        with cf.ThreadPoolExecutor(12) as ex:
            raw["ll"] = dict(ex.map(ll, dict.fromkeys(s["cg"] for s in seed)))
        prod = {p["base_currency"]: p["id"] for p in S.get_json(S.CB + "/products") if p["quote_currency"] == "USD"}

        def cb(s):
            p = prod.get(s["id"].upper())
            return s["id"], S.coinbase_daily(p, max(min(raw["cm"][s["srcId"]]), "2015-07-20"), L) if p and s["src"] == "cm" else {}
        with cf.ThreadPoolExecutor(6) as ex:
            raw["cb"] = dict(ex.map(cb, seed))
        if cp:
            json.dump(raw, open(cp, "w"))
    nm = names()
    files, reg, audit = {}, [], {}
    for s in seed:
        i = s["id"]
        a = raw["cm"][s["srcId"]] if s["src"] == "cm" else raw["ll"][s["cg"]]
        a = {d: p for d, p in a.items() if s.get("start", "") <= d <= s.get("end", L)}
        b = raw["ll"][s["cg"]] if s["src"] == "cm" else {}
        c = raw["cb"].get(i, {}) if s["src"] == "cm" else {}
        f = files[i] = pack(i, a, b, c, min(s.get("end", L), L))
        audit[i] = audit_coin(a, b, c, f)
        reg.append(entry(s, f, nm, min((d for d in b if d >= f["start"]), default=None) if s["src"] == "cm" else None))
    return files, reg, audit


def entry(s, f, nm, second_from):
    vals = series(f)
    e = {"id": s["id"], "sym": s.get("sym", s["id"].upper()), "name": s.get("name") or nm.get(s["srcId"], s["id"].upper()),
         "src": {"cm": "Coin Metrics", "dl": "DefiLlama"}[s["src"]], "srcId": s["srcId"], "llamaId": "coingecko:" + s["cg"], "group": s["group"],
         "first": f["start"], "last": max(vals), "status": s.get("status", "active"), "days": len(vals), "gaps": len(f["p"]) - len(vals)}
    if s.get("kind"):
        e["kind"] = s["kind"]
    if second_from and second_from > f["start"]:
        e["singleUntil"] = second_from
    if s.get("note"):
        e["note"] = s["note"]
    return e


def audit_coin(a, b, c, f):
    """Compare the primary series with a second source at shifts of -1, 0 and +1 days."""
    def errs(o, k):
        return [gap(p, o[S.add(d, k)]) for d, p in a.items() if o.get(S.add(d, k))]
    r = {}
    for name, o in (("defillama", b), ("coinbase", c)):
        e = errs(o, 0)
        if len(e) < 5:
            continue
        m = [st.median(x) if x else None for x in (errs(o, -1), e, errs(o, 1))]
        q = sorted(e)
        r[name] = {"dates": len(e), "median_diff_pct": round(100 * m[1], 3), "p95_diff_pct": round(100 * q[int(.95 * (len(q) - 1))], 2),
                   "within_5pct": round(100 * sum(x <= .05 for x in e) / len(e), 2),
                   "median_if_shifted_pct": [round(100 * m[0], 2), round(100 * m[2], 2)], "aligned": m[1] < m[0] and m[1] < m[2]}
    r["withheld"] = len(f.get("w", []))
    r["flagged"] = len(f.get("f", []))
    return r


# ----------------------------------------------------------------- daily build
def daily(L):
    reg = load("registry.json")["coins"]
    seed = {s["id"]: s for s in seeds()}
    files = {c["id"]: load(f"coins/{c['id']}.json") for c in reg}
    live = [c for c in reg if not seed[c["id"]].get("end")]
    frm = S.add(min(L, min(S.add(files[c["id"]]["start"], len(files[c["id"]]["p"]) - 1) for c in live)), -7)
    span = [S.add(frm, k) for k in range((dt.date.fromisoformat(L) - dt.date.fromisoformat(frm)).days + 1)]
    cm = S.coinmetrics([c["srcId"] for c in live if c["src"] == "Coin Metrics"], frm, L)
    ll = {d: llama_at(d, [c["llamaId"] for c in live]) for d in span}
    revised = 0
    for c in live:
        f, i = files[c["id"]], c["id"]
        prim = cm.get(c["srcId"], {}) if c["src"] == "Coin Metrics" else {d: ll[d].get(c["llamaId"]) for d in span}
        hold, flag = set(f.get("w", [])), set(f.get("f", []))
        n0 = (dt.date.fromisoformat(span[0]) - dt.date.fromisoformat(f["start"])).days
        for k, d in enumerate(span):
            j = n0 + k
            if j < 0:
                continue
            while len(f["p"]) <= j:
                f["p"].append(None)
            v = prim.get(d)
            if not v:
                continue  # never overwrite a stored close with nothing
            verdict = judge(v, ll[d].get(c["llamaId"]) if c["src"] == "Coin Metrics" else None, None)
            new = None if verdict == "hold" else sig(v)
            old = f["p"][j]
            if old is not None and new is not None and gap(old, new) > 1e-3:
                revised += 1
            if new is None and old is not None:
                continue  # it passed when first published with more evidence (Coinbase); keep it
            if new is None:
                hold.add(j)
            else:
                f["p"][j] = new
                hold.discard(j)
                (flag.add if verdict == "flag" else flag.discard)(j)
        for key, val in (("f", flag), ("w", hold)):
            if val:
                f[key] = sorted(val)
            else:
                f.pop(key, None)
        vals = series(f)
        c["last"], c["days"], c["gaps"] = max(vals), len(vals), len(f["p"]) - len(vals)
    return files, reg, revised, ll


def llama_at(d, keys):
    """Second source for the close of day d: the DefiLlama point nearest 00:00 UTC on d+1."""
    t, out = S.day_ts(S.add(d, 1)), {}
    for k in range(0, len(keys), 60):
        j = S.get_json(f"{S.LLAMA}/prices/historical/{t}/{','.join(keys[k:k + 60])}?searchWidth=1h")
        for key, v in j["coins"].items():
            if abs(v["timestamp"] - t) <= S.LLAMA_MAX_OFFSET:
                out[key] = float(v["price"])
    return out


def sample_audit(files, reg, L, coins=60, per=8):
    """Random re-check of published closes, different every day."""
    rnd, rows = random.Random(L), []
    pick = rnd.sample([c for c in reg if c["src"] == "Coin Metrics"], coins)
    for k in range(0, len(pick), 10):
        q, want = {}, {}
        for c in pick[k:k + 10]:
            vals = [d for d in series(files[c["id"]]) if d >= max("2018-03-01", c.get("singleUntil", ""))]
            for d in rnd.sample(vals, min(per, len(vals))):
                q.setdefault(c["llamaId"], []).append(S.day_ts(S.add(d, 1)))
                want[(c["llamaId"], S.day_ts(S.add(d, 1)))] = (c["id"], d)
        import urllib.parse
        j = S.get_json(f"{S.LLAMA}/batchHistorical?coins={urllib.parse.quote(json.dumps(q))}&searchWidth=1800")
        for key, v in j["coins"].items():
            for p in v["prices"]:
                t = round(p["timestamp"] / S.DAY) * S.DAY
                if (key, t) in want:
                    i, d = want[(key, t)]
                    rows.append((i, d, gap(series(files[i])[d], p["price"])))
    e = sorted(r[2] for r in rows)
    return {"date": L, "checked": len(rows), "median_diff_pct": round(100 * st.median(e), 3) if e else None,
            "within_5pct": round(100 * sum(x <= .05 for x in e) / len(e), 2) if e else None, "worst": [
                {"coin": r[0], "date": r[1], "diff_pct": round(100 * (math.exp(r[2]) - 1), 1)} for r in sorted(rows, key=lambda r: -r[2])[:3]]}


# ---------------------------------------------------------------------- checks
def checks(files, reg, L, prev_last):
    out = []

    def add(cid, name, ok, detail=""):
        out.append({"id": cid, "name": name, "status": "pass" if ok else "fail", "detail": detail})
    ids = [c["id"] for c in reg]
    add("ids", "Every coin id, source id and price id is used once", len(set(ids)) == len(ids)
        and len({(c["src"], c["srcId"]) for c in reg}) == len(reg) and len({c["llamaId"] for c in reg}) == len(reg))
    bad = [i for i in ids if any(p is not None and not p > 0 for p in files[i]["p"])]
    add("positive", "No zero or negative prices", not bad, str(bad[:5]))
    bad = [c["id"] for c in reg if (dt.date.fromisoformat(c["last"]) - dt.date.fromisoformat(c["first"])).days + 1 > len(files[c["id"]]["p"])]
    add("dates", "One slot per calendar day, no duplicate dates, nothing after the last close", not bad and all(
        S.add(files[i]["start"], len(files[i]["p"]) - 1) <= L for i in ids), str(bad[:5]))
    ov = {s["id"]: s for s in seeds()}
    odd = []
    for i in ids:
        v = series(files[i])
        ds = sorted(d for d in v if v[d] > 0)
        for a, b in zip(ds, ds[1:]):
            r = v[b] / v[a]
            if (r > 10 or r < .1) and b not in ov[i].get("jumps_ok", []) and not (i == "lunc" and "2022-05-11" <= b <= "2022-05-31"):
                odd.append(f"{i} {a} to {b}: {r:.3g}x")
    add("jumps", "No unexplained move above 10x between closes", not odd, "; ".join(odd[:6]))
    miss = []
    for c, ref in REF.items():
        v = series(files[c])
        miss += [f"{c} {y}" for y, p in ref.items() if gap(v[f"{y}-12-24"], p) > 1e-4]
    add("reference", "13 reference closes for BTC and AVAX on 24 December match to 0.01 percent", not miss, str(miss))
    act = [c for c in reg if c["status"] in ("active", "collapsed", "relaunched")]
    late = [c["id"] for c in act if c["last"] < L]
    add("fresh", f"At least 95 percent of tracked coins have a close for {L}", len(late) <= .05 * len(act), f"missing: {', '.join(late) or 'none'}")
    core = [i for i in ("btc", "eth", "sol", "avax") if series(files[i]).get(L) is None]
    add("core", f"BTC, ETH, SOL and AVAX have a close for {L}", not core, str(core))
    thin = [f"{c['id']} {100 * c['gaps'] / len(files[c['id']]['p']):.0f}%" for c in reg if c["gaps"] > .15 * len(files[c["id"]]["p"])]
    add("gaps", "No coin has gaps on more than 15 percent of its days", not thin, ", ".join(thin))
    if prev_last:
        add("forward", "The data never moves backwards", L >= prev_last, f"{prev_last} to {L}")
    return out


def shift_check(files, reg, L, ll):
    """Would the newest closes fit better if every date were one day off?"""
    def med(k):
        o = ll[S.add(L, k)]
        return st.median(gap(series(files[c["id"]])[L], o[c["llamaId"]]) for c in reg
                         if c["src"] == "Coin Metrics" and c["last"] == L and o.get(c["llamaId"]))
    a, b = med(0), med(-1)
    return {"id": "shift", "name": f"Closes for {L} match the second source for the same day, not the day before",
            "status": "pass" if a < b and a < .02 else "fail", "detail": f"median gap {100 * a:.2f}% on the same day, {100 * b:.2f}% one day off"}


# --------------------------------------------------------------------- publish
def publish(files, reg, L, val, now):
    for i, f in files.items():
        dump(f"coins/{i}.json", f)
    dump("registry.json", {"rule": "price of day D = UTC daily close of D", "asOf": L, "coins": reg}, indent=1)
    # small list for the first screen
    dump("coins.json", {"asOf": L, "coins": [[c["id"], c["sym"], c["name"], c["group"], c["status"], c["first"], c["last"], c["src"][0], c["llamaId"][10:],
                                               c.get("singleUntil", ""), c.get("kind", ""), c.get("note", "")] for c in reg]})
    days = {}
    for i, f in files.items():
        for d, p in series(f).items():
            days.setdefault(d[5:], {}).setdefault(i, {})[d[:4]] = p
    for md, c in days.items():
        dump(f"days/{md}.json", {i: [int(min(v))] + [v.get(str(y)) for y in range(int(min(v)), int(max(v)) + 1)] for i, v in c.items()})
    dump("last.json", {"asOf": L, "p": {c["id"]: [c["last"], series(files[c["id"]])[c["last"]]] for c in reg}})
    try:
        cur = S.llama_current([c["llamaId"][10:] for c in reg if c["last"] >= S.add(L, -3)])
        dump("live.json", {c["id"]: [cur[c["llamaId"][10:]]["p"], cur[c["llamaId"][10:]]["t"]] for c in reg if c["llamaId"][10:] in cur and c["last"] >= S.add(L, -3)})
    except Exception as e:  # noqa: BLE001  the live price is an extra, closes do not depend on it
        print("live prices skipped:", e)
    try:
        fg = S.fear_greed()
        a = min(fg)
        n = (dt.date.fromisoformat(max(fg)) - dt.date.fromisoformat(a)).days + 1
        dump("fng.json", {"start": a, "v": [fg.get(S.add(a, k)) for k in range(n)]})
    except Exception as e:  # noqa: BLE001
        print("fear and greed skipped:", e)
    dump("validation.json", val, indent=1)
    dump("health.json", {"status": "ok", "last_success": now, "last_close": L, "failed_checks": []}, indent=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--cache", help="folder for raw downloads (development only)")
    ap.add_argument("--skip-if-current", action="store_true", help="do nothing when yesterday is already published")
    ap.add_argument("--last", help="last complete UTC day, default yesterday")
    a = ap.parse_args()
    t0 = time.time()
    utc = dt.datetime.now(dt.timezone.utc)
    now = utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    L = a.last or (utc.date() - dt.timedelta(1)).isoformat()
    old = load("validation.json") if os.path.exists(os.path.join(DATA, "validation.json")) else {}
    prev = old.get("last_close")
    if a.skip_if_current and prev == L and load("health.json").get("status") == "ok":
        print(f"{L} is already published")
        return 0
    probe = S.coinmetrics(["btc", "avax"], L, L)
    if not all(probe.values()):
        print(f"no close for {L} yet")
        return 3
    if a.full:
        files, reg, audit = full(L, a.cache)
        checked = checks(files, reg, L, prev)
        two = {i: r for i, r in audit.items() if "defillama" in r}
        odd = [i for i, r in two.items() if not all(r[k]["aligned"] for k in ("defillama", "coinbase") if k in r)]
        checked.append({"id": "shift", "name": "Every coin fits its second source best with no date shift", "status": "fail" if odd else "pass", "detail": str(odd)})
        far = [f"{i} {r['defillama']['median_diff_pct']}%" for i, r in two.items() if r["defillama"]["median_diff_pct"] > 1]
        checked.append({"id": "mapping", "name": "Every Coin Metrics series has a median gap under 1 percent to its DefiLlama id (right token)", "status": "fail" if far else "pass", "detail": ", ".join(far)})
        fa = {"date": now[:10], "coins": len(two), "dates_compared": sum(r["defillama"]["dates"] for r in two.values()),
              "coinbase_dates_compared": sum(r["coinbase"]["dates"] for r in two.values() if "coinbase" in r),
              "withheld": sum(r["withheld"] for r in audit.values()), "flagged": sum(r["flagged"] for r in audit.values()),
              "median_of_medians_pct": round(st.median(r["defillama"]["median_diff_pct"] for r in two.values()), 3), "per_coin": audit}
        extra = {"daily_sample": old.get("daily_sample")}
    else:
        files, reg, revised, ll = daily(L)
        checked = checks(files, reg, L, prev) + [shift_check(files, reg, L, ll)]
        fa = old.get("full_audit")
        smp = sample_audit(files, reg, L)
        checked.append({"id": "sample", "name": "Random sample of published closes agrees with DefiLlama (95 percent within 5 percent)",
                        "status": "pass" if smp["checked"] >= 200 and smp["within_5pct"] >= 95 else "fail", "detail": f"{smp['checked']} closes, {smp['within_5pct']}% within 5 percent"})
        extra = {"daily_sample": smp, "revised_by_source": revised}
    failed = [c for c in checked if c["status"] == "fail"]
    val = {"generated": now, "last_close": L, "tolerance": {
        "flag": "10 percent against the second source", "withhold": "25 percent, unless Coinbase backs the primary source within 10 percent"},
        "checks": checked, **{k: v for k, v in extra.items() if v is not None}, "onchain": old.get("onchain"), "recompute": old.get("recompute"), "full_audit": fa}
    for c in checked:
        print(f"  [{c['status']}] {c['name']}  {c['detail'][:200]}")
    if failed:
        h = load("health.json") if os.path.exists(os.path.join(DATA, "health.json")) else {}
        dump("health.json", {"status": "failed", "last_success": h.get("last_success"), "last_close": h.get("last_close"), "last_attempt": now,
                             "failed_checks": [c["name"] + ": " + c["detail"] for c in failed]}, indent=1)
        print("FAILED, last good data kept")
        return 2
    publish(files, reg, L, val, now)
    print(f"published {len(reg)} coins to {L} in {time.time() - t0:.0f} s")
    return 0


def guarded():
    try:
        return main()
    except Exception as e:  # noqa: BLE001  a source that is down must mark the page as stale, not leave it silent
        h = load("health.json") if os.path.exists(os.path.join(DATA, "health.json")) else {}
        dump("health.json", {"status": "failed", "last_success": h.get("last_success"), "last_close": h.get("last_close"),
                             "last_attempt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "failed_checks": [f"{type(e).__name__}: {str(e)[:200]}"]}, indent=1)
        print("FAILED, last good data kept:", type(e).__name__, str(e)[:300])
        return 2


if __name__ == "__main__":
    sys.exit(guarded())
