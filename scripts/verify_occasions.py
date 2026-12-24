"""Moving occasions: the actual date in each year, checked against the sources named here. Writes data/occasions.json."""
import datetime as dt
import html
import json
import os
import re
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Y0, Y1 = 2010, 2026        # announced dates (Eid) exist up to here: raise it each year
Y2 = 2030                 # rule-based calendars are filled ahead
UA = {"User-Agent": "crypto-time-machine/1.0 (date check)"}
MON = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}


def page(u):
    try:
        t = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40).read()
    except Exception:  # noqa: BLE001  some servers send an incomplete certificate chain that only curl resolves
        t = subprocess.run(["curl", "-sL", "-m", "40", u], capture_output=True).stdout
    t = t.decode("utf8", "replace")
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style).*?</\1>", " ", t))))


def eid():
    """van Gent: per Hijri year, each date twice: calendar date, then the date after Saudi moon-sighting changes."""
    u = "https://webspace.science.uu.nl/~gent0113/islam/ummalqura_adjust.htm"
    t, d = page(u), r"(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (20\d\d)"
    fitr, adha = {}, {}
    for h in range(1431, 1448):
        a = t.find(f" {h} ")
        b = t.find(f" {h + 1} ", a)
        x = [dt.date(int(y), MON[m], int(q)) for q, m, y in re.findall(d, t[a:b if b > 0 else a + 400])]
        # layout: 1 Muharram, [adjusted], 1 Ramadan x2, 1 Shawwal x2, 1 Dhu al-Hijja x2, 10 Dhu al-Hijja x2
        if len(x) < 8:
            continue
        f, z = x[-5], x[-1]
        fitr[str(f.year)], adha[str(z.year)] = f.isoformat(), z.isoformat()
    w = page("https://en.wikipedia.org/wiki/Eid_al-Fitr")
    full = {m[:3]: m for m in "January February March April May June July August September October November December".split()}
    w = w[w.find("Recent dates of Eid al-Fitr in Saudi Arabia"):][:2500]
    second = {}
    for m in re.finditer(r"14\d\d (\d+) (\w+) (20\d\d) (\d+) (\w+) (20\d\d)", w):
        if m.group(5)[:3] in full:
            second[m.group(6)] = dt.date(int(m.group(6)), MON[m.group(5)[:3]], int(m.group(4))).isoformat()
    return fitr, adha, second, u


def lunar_new_year():
    out = {}
    for y in range(Y0, Y2 + 1):
        t = page(f"https://www.hko.gov.hk/en/gts/time/calendar/text/files/T{y}e.txt")
        m = re.search(r"(\d{4})/(\d+)/(\d+) 1st Lunar month", t, re.I)
        out[str(y)] = dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3))).isoformat()
    return out


def nowruz():
    """1 Farvardin in the Iranian calendar, from the table of Solar Hijri years."""
    t = page("https://en.wikipedia.org/wiki/Solar_Hijri_calendar")
    out = {}
    for m in re.finditer(r"1[34]\d\d\*? (\d\d) March (20\d\d) \D{1,3} \d\d March 20\d\d", t):
        out[m.group(2)] = f"{m.group(2)}-03-{m.group(1)}"
    return out


def thanksgiving(y):
    d = dt.date(y, 11, 1)
    return d + dt.timedelta((3 - d.weekday()) % 7 + 21)


def main():
    fitr, adha, second, src = eid()
    lny, nz = lunar_new_year(), nowruz()
    yrs = [str(y) for y in range(Y0, Y1 + 1)]
    for n, t in (("fitr", fitr), ("adha", adha), ("lny", lny), ("nowruz", nz)):
        print(n, len(t), "missing", [y for y in yrs if y not in t], [t.get(y, "")[5:] for y in yrs])
    diff = [(y, fitr[y], second[y]) for y in yrs if y in fitr and y in second and fitr[y] != second[y]]
    print("Eid al-Fitr against the second source:", len([y for y in yrs if y in second]), "years, differences", diff)
    bad = [y for y in yrs if any(y not in t for t in (fitr, adha, lny, nz))] + diff
    tg = {str(y): thanksgiving(y).isoformat() for y in range(Y0, Y2 + 1)}
    bf = {y: (dt.date.fromisoformat(d) + dt.timedelta(1)).isoformat() for y, d in tg.items()}
    cut = lambda t: {y: t[y] for y in sorted(t) if Y0 <= int(y) <= Y2}  # noqa: E731
    out = {"moving": [
        {"id": "nowruz", "name": "Nowruz", "dates": cut(nz), "ref": "1 Farvardin in the official calendar of Iran", "url": "https://en.wikipedia.org/wiki/Solar_Hijri_calendar"},
        {"id": "eid-al-fitr", "name": "Eid al-Fitr", "dates": cut(fitr), "ref": "date announced in Saudi Arabia. Other countries can differ by a day", "url": src},
        {"id": "eid-al-adha", "name": "Eid al-Adha", "dates": cut(adha), "ref": "date announced in Saudi Arabia. Other countries can differ by a day", "url": src},
        {"id": "lunar-new-year", "name": "Lunar New Year", "dates": cut(lny), "ref": "Hong Kong Observatory calendar tables", "url": "https://www.hko.gov.hk/en/gts/time/conversion.htm"},
        {"id": "thanksgiving", "name": "Thanksgiving", "dates": tg, "ref": "US holiday, fourth Thursday of November (5 U.S.C. 6103)", "url": "https://www.law.cornell.edu/uscode/text/5/6103"},
        {"id": "black-friday", "name": "Black Friday", "dates": bf, "ref": "the day after US Thanksgiving", "url": "https://www.law.cornell.edu/uscode/text/5/6103"},
        {"id": "oman-national-day", "name": "Oman National Day", "dates": {y: f"{y}-11-{'18' if int(y) < 2025 else '20'}" for y in map(str, range(Y0, Y2 + 1))},
         "ref": "18 November until 2024, 20 November since Royal Decree 15/2025", "url": "https://www.thearabianstories.com/2025/01/21/his-majesty-issues-royal-decree-on-omans-national-day-holidays/"}],
        "fixed": [
        {"md": "12-25", "name": "Christmas"}, {"md": "01-01", "name": "New Year"}, {"md": "02-14", "name": "Valentine's Day"},
        {"md": "05-22", "name": "Bitcoin Pizza Day"}, {"md": "09-21", "name": "Avalanche mainnet anniversary"},
        {"md": "11-28", "name": "BTC halving day 2012"}, {"md": "07-09", "name": "BTC halving day 2016"},
        {"md": "05-11", "name": "BTC halving day 2020"}, {"md": "04-20", "name": "BTC halving day 2024"}]}
    if bad:
        print("NOT WRITTEN", bad)
        return 1
    with open(os.path.join(ROOT, "data/occasions.json"), "w", encoding="utf8", newline="\n") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
