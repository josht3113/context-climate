#!/usr/bin/env python3
"""
ContextClimate — Solar Output "typical" baseline per roster station.

Source: NSRDB GOES Aggregated PSM v4 (National Laboratory of the Rockies,
formerly NREL), hourly GHI and clear-sky GHI, 1998–2024, one station-year
per request (CSV endpoint: ≤ 2,000 requests/day, ≤ 1 per second).

Resumable backfill. Each run fetches up to --budget station-years that are
not cached yet, Islip first, then the roster in order, and stops before the
daily limit. Per-station caches live OUTSIDE public/ (not deployed):

  data/solar-ground-cache/<ID>.json
     {"y": {"1998": [daily mean GHI W/m², 366 slots, Feb 29 = slot 59 (null in
                     non-leap years)], ...},
      "c": {"1998": [daily mean clear-sky GHI], ...},
      "h": [[sum, n] × 24 LST hour-ends] × 24 half-months   (GHI)
      "hc": same for clear-sky,
      "done": [years complete]}

A station is published to public/data/solar-ground/<ID>.json once every
year in the range is cached:

  doy  min/p05/p10/p25/p50/p75/p90/p95/max/mean of daily mean GHI (W/m²), pooled ±7 days
       across years for each of 366 slots
  clr  mean daily clear-sky GHI per slot (same pooling)
  prof mean GHI by half-month (24) × LST hour-end 1..24, W/m²
  profc the same for clear sky

Usage:
  python3 scripts/build_solar_ground.py --key KEY --email EMAIL [--budget 1800] [--only KISP,KJFK]
"""
import argparse, csv, io, json, os, re, sys, time, urllib.request, urllib.error
from datetime import date, datetime, timedelta

API = "https://developer.nlr.gov/api/nsrdb/v2/solar/nsrdb-GOES-aggregated-v4-0-0-download.csv"
Y0, Y1 = 1998, 2024
CACHE = "data/solar-ground-cache"
OUT = "public/data/solar-ground"
STD = {"ET": -5, "CT": -6, "MT": -7, "PT": -8, "AK": -9, "HI": -10, "AZ": -7, "AT": -4}
UA = {"User-Agent": "contextclimate-pipeline/1.0 (contextclimate.io)"}


def roster():
    txt = open("public/station-roster.js").read()
    rows = re.findall(r'\["([A-Z0-9]{3,4})","([^"]*)","([A-Z]{2})",(-?[\d.]+),(-?[\d.]+),"([A-Z]{2})"\]', txt)
    return [{"id": r[0], "name": r[1], "st": r[2], "lat": float(r[3]), "lon": float(r[4]), "tz": r[5]} for r in rows]


def slot(d):
    """366-slot index with Feb 29 = 59."""
    s = d.timetuple().tm_yday - 1
    leap = d.year % 4 == 0 and (d.year % 100 != 0 or d.year % 400 == 0)
    if not leap and s >= 59:
        s += 1
    return s


def half_month(d):
    return (d.month - 1) * 2 + (0 if d.day <= 15 else 1)


class Throttle(Exception):
    pass


def fetch_year(stn, year, key, email):
    url = (f"{API}?api_key={key}&email={email}&wkt=POINT({stn['lon']}%20{stn['lat']})"
           f"&names={year}&interval=60&attributes=ghi,clearsky_ghi&utc=true&leap_day=true")
    for k in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                rem = r.headers.get("X-Ratelimit-Remaining")
                return r.read().decode("utf-8", "replace"), rem
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")[:300]
            if e.code == 429 or "OVER_RATE_LIMIT" in body:
                raise Throttle(body)
            if e.code in (400, 404):
                return None, body
            time.sleep(10 * (k + 1))
        except Exception as e:
            time.sleep(10 * (k + 1))
    return None, "failed"


def parse(txt, off):
    """→ (daily GHI mean by LST date, daily clear-sky mean, hourly records [(lst_hour_end_dt, ghi, clr)])"""
    lines = txt.splitlines()[2:]
    days, dclr, hrs = {}, {}, []
    for r in csv.DictReader(lines):
        t = datetime(int(r["Year"]), int(r["Month"]), int(r["Day"]), int(r["Hour"]), int(r["Minute"]))
        end = t + timedelta(minutes=60 - int(r["Minute"]))  # HH:30 sample stands for HH:00–HH+1:00
        lst = end + timedelta(hours=off)
        d = (lst - timedelta(minutes=1)).date()            # hour ending 00:00 belongs to the previous day
        g, c = max(0.0, float(r["GHI"])), max(0.0, float(r["Clearsky GHI"]))
        h = lst.hour or 24
        days.setdefault(d, {})[h] = g; dclr.setdefault(d, {})[h] = c
        hrs.append((d, h, g, c))
    # a day is complete when every hour is present, or when the only missing hours are
    # night hours at the ends of the UTC file (hour-ends 1–5 or 20–24, no clear-sky sun)
    night = set(range(1, 6)) | set(range(20, 25))
    ok = lambda hs, cs: all(h in hs or (h in night) for h in range(1, 25)) and len(hs) >= 18 and \
        all(cs.get(h, 0) == 0 for h in range(1, 25) if h not in hs)
    dm = {d: sum(v.values()) / 24 for d, v in days.items() if ok(v, dclr[d])}
    cm = {d: sum(dclr[d].values()) / 24 for d in dm}
    return dm, cm, hrs


def load_cache(sid):
    p = f"{CACHE}/{sid}.json"
    if os.path.exists(p):
        return json.load(open(p))
    return {"y": {}, "c": {}, "h": [[[0, 0] for _ in range(24)] for _ in range(24)],
            "hc": [[[0, 0] for _ in range(24)] for _ in range(24)], "done": []}


def add_year(cache, year, dm, cm, hrs):
    arr, arc = [None] * 366, [None] * 366
    for d, v in dm.items():
        if d.year == year:
            arr[slot(d)] = round(v, 1)
    for d, v in cm.items():
        if d.year == year:
            arc[slot(d)] = round(v, 1)
    cache["y"][str(year)] = arr; cache["c"][str(year)] = arc
    for d, h, g, c in hrs:
        if d.year != year:
            continue
        hm = half_month(d)
        cache["h"][hm][h - 1][0] += g; cache["h"][hm][h - 1][1] += 1
        cache["hc"][hm][h - 1][0] += c; cache["hc"][hm][h - 1][1] += 1
    if year not in cache["done"]:
        cache["done"].append(year); cache["done"].sort()


def pct(vals, q):
    v = sorted(vals); n = len(v)
    if not n:
        return None
    k = (n - 1) * q; f = int(k); c = min(f + 1, n - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def publish(stn, cache):
    years = [str(y) for y in range(Y0, Y1 + 1)]
    P = {k: [] for k in ("min", "p05", "p10", "p25", "p50", "p75", "p90", "p95", "max", "mean")}
    clr = []
    for s in range(366):
        pool, pc = [], []
        for dd in range(-7, 8):
            j = s + dd
            if j < 0: j += 366
            if j >= 366: j -= 366
            for y in years:
                v = cache["y"].get(y, [None] * 366)[j]
                if v is not None: pool.append(v)
                c = cache["c"].get(y, [None] * 366)[j]
                if c is not None: pc.append(c)
        for k, q in (("min", 0), ("p05", .05), ("p10", .1), ("p25", .25), ("p50", .5), ("p75", .75), ("p90", .9), ("p95", .95), ("max", 1)):
            x = pct(pool, q); P[k].append(None if x is None else round(x, 1))
        P["mean"].append(round(sum(pool) / len(pool), 1) if pool else None)
        clr.append(round(sum(pc) / len(pc), 1) if pc else None)
    prof = [[round(a / n, 1) if n else 0 for a, n in hm] for hm in cache["h"]]
    profc = [[round(a / n, 1) if n else 0 for a, n in hm] for hm in cache["hc"]]
    out = {"id": stn["id"], "name": stn["name"], "lat": stn["lat"], "lon": stn["lon"], "std_offset": STD[stn["tz"]],
           "years": [Y0, Y1], "n_years": len(cache["done"]), "units": "W/m², 24-hour mean (daily) or hourly mean (prof); LST hour-ends",
           "src": "NSRDB GOES Aggregated PSM v4 (National Laboratory of the Rockies), hourly GHI and clear-sky GHI",
           "doy": P, "clr": clr, "prof": prof, "profc": profc}
    os.makedirs(OUT, exist_ok=True)
    json.dump(out, open(f"{OUT}/{stn['id']}.json", "w"), separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", required=True)
    ap.add_argument("--email", required=True)
    ap.add_argument("--budget", type=int, default=1800)
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    os.makedirs(CACHE, exist_ok=True)
    stns = roster()
    if a.only:
        want = a.only.split(","); stns = [s for s in stns if s["id"] in want]
    stns.sort(key=lambda s: (s["id"] != "KISP",))
    used, published = 0, 0
    for s in stns:
        cache = load_cache(s["id"])
        todo = [y for y in range(Y0, Y1 + 1) if y not in cache["done"] and str(y) not in cache.get("skip", {})]
        for y in todo:
            if used >= a.budget:
                break
            try:
                txt, rem = fetch_year(s, y, a.key, a.email)
            except Throttle as e:
                print(f"rate limited: {e}", flush=True); a.budget = used; break
            used += 1
            if not txt:
                cache.setdefault("skip", {})[str(y)] = str(rem)[:120]
                print(f"{s['id']} {y}: no data ({rem})", flush=True)
            else:
                dm, cm, hrs = parse(txt, STD[s["tz"]])
                if len(dm) < 300:
                    print(f"{s['id']} {y}: only {len(dm)} complete days — not cached", flush=True)
                else:
                    add_year(cache, y, dm, cm, hrs)
                print(f"{s['id']} {y}: {len(dm)} days · remaining {rem}", flush=True)
            json.dump(cache, open(f"{CACHE}/{s['id']}.json", "w"), separators=(",", ":"))
            time.sleep(1.1)
        complete = all((y in cache["done"]) or (str(y) in cache.get("skip", {})) for y in range(Y0, Y1 + 1))
        if complete and len(cache["done"]) >= 20:
            publish(s, cache); published += 1
        if used >= a.budget:
            break
    # republish any complete station (cheap) so format changes roll out
    for s in roster():
        p = f"{CACHE}/{s['id']}.json"
        if os.path.exists(p):
            c = json.load(open(p))
            if len(c["done"]) >= 20 and all((y in c["done"]) or (str(y) in c.get("skip", {})) for y in range(Y0, Y1 + 1)):
                publish(s, c)
    n_pub = len(os.listdir(OUT)) if os.path.isdir(OUT) else 0
    print(f"used {used} requests; {n_pub} stations published", flush=True)


if __name__ == "__main__":
    main()
