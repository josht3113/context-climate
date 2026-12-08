#!/usr/bin/env python3
"""
Solar Output — ground-truth referee.

Compares two satellite irradiance products against the USCRN pyranometers
(Kipp & Zonen SP Lite, hourly mean W/m², local standard time):

  * Open-Meteo Satellite Radiation API, GOES-19 (the tool's live feed),
    7 Apr 2025 onward
  * NSRDB GOES Aggregated PSM v4 (the tool's "typical" baseline), one
    sample year (2024) at a subset of stations

Only complete USCRN days (24 valid hours, flag 0) are used. Both products
are summed over the same local-standard-time hours. Output: per-station
monthly sums for each pair, so ratios can be pooled any way afterwards.

Usage:  python3 scripts/solar_referee.py OUT.json [--nsrdb-key KEY --nsrdb-email EMAIL --nsrdb-n N]
"""
import argparse, csv, io, json, sys, threading, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor, as_completed
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

UA = {"User-Agent": "contextclimate-pipeline/1.0 (contextclimate.io)"}
CRN = "https://www.ncei.noaa.gov/pub/data/uscrn/products"
OM_SAT = "https://satellite-api.open-meteo.com/v1/archive"
NSRDB = "https://developer.nlr.gov/api/nsrdb/v2/solar/nsrdb-GOES-aggregated-v4-0-0-download.csv"
GOES_START = date(2025, 4, 7)


def get(url, timeout=120, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read().decode("utf-8", "replace"), dict(r.headers)
        except urllib.error.HTTPError as e:
            if e.code in (404, 400):
                return None, {"status": e.code, "body": e.read().decode("utf-8", "replace")[:300]}
            time.sleep(3 * (k + 1))
        except Exception:
            time.sleep(3 * (k + 1))
    return None, {}


def stations():
    txt, _ = get(f"{CRN}/stations.tsv")
    out = []
    for r in csv.DictReader(io.StringIO(txt), delimiter="\t"):
        if r["NETWORK"] != "USCRN" or r["OPERATION"] != "Operational" or r["STATE"] in ("AK", "HI"):
            continue
        loc = r["LOCATION"].replace(" ", "_")
        vec = r["VECTOR"].replace(" ", "_")
        out.append({"wban": r["WBAN"], "st": r["STATE"], "name": f"{r['LOCATION']} {r['VECTOR']}".strip(),
                    "file": f"{r['STATE']}_{loc}_{vec}", "lat": float(r["LATITUDE"]), "lon": float(r["LONGITUDE"])})
    return out


def crn_hourly(stn, year):
    """{(LST date, hour-end 1..24): W/m2}, plus LST offset hours."""
    txt, _ = get(f"{CRN}/hourly02/{year}/CRNH0203-{year}-{stn['file']}.txt")
    if not txt:
        return {}, None
    vals, off = {}, None
    for ln in txt.splitlines():
        f = ln.split()
        if len(f) < 15:
            continue
        utc = datetime.strptime(f[1] + f[2], "%Y%m%d%H%M")
        lst = datetime.strptime(f[3] + f[4], "%Y%m%d%H%M")
        if off is None:
            off = round((lst - utc).total_seconds() / 3600)
        sr, fl = float(f[13]), f[14]
        if sr < -90 or fl != "0":
            continue
        # hour-end stamp: 0100 = 00:00–01:00 of that LST date; 0000 = hour 24 of the previous date
        if lst.hour == 0:
            d, h = (lst - timedelta(days=1)).date(), 24
        else:
            d, h = lst.date(), lst.hour
        vals[(d, h)] = max(sr, 0.0)
    return vals, off


def complete_days(vals):
    by = defaultdict(dict)
    for (d, h), v in vals.items():
        by[d][h] = v
    return {d: hs for d, hs in by.items() if len(hs) == 24}


def om_hourly_lst(stn, off, start, end):
    """Open-Meteo GOES hourly (preceding-hour mean, UTC) mapped to LST hour-end keys."""
    url = (f"{OM_SAT}?latitude={stn['lat']}&longitude={stn['lon']}&hourly=shortwave_radiation"
           f"&models=satellite_radiation_seamless&start_date={start}&end_date={end}&timezone=GMT")
    txt, hdr = get(url, timeout=180)
    if not txt:
        return {}
    j = json.loads(txt)
    out = {}
    for t, v in zip(j["hourly"]["time"], j["hourly"]["shortwave_radiation"]):
        if v is None:
            continue
        lst = datetime.fromisoformat(t) + timedelta(hours=off)
        if lst.hour == 0:
            out[((lst - timedelta(days=1)).date(), 24)] = v
        else:
            out[(lst.date(), lst.hour)] = v
    return out


def nsrdb_hourly_lst(stn, off, year, key, email):
    url = (f"{NSRDB}?api_key={key}&email={email}&wkt=POINT({stn['lon']}%20{stn['lat']})"
           f"&names={year}&interval=60&attributes=ghi,clearsky_ghi&utc=true&leap_day=true")
    txt, hdr = get(url, timeout=180)
    if not txt:
        return {}, hdr
    lines = txt.splitlines()[2:]
    out = {}
    for r in csv.DictReader(lines):
        # NSRDB hourly stamps are the interval start (HH:30 for hourly = centre? PSM4 uses HH:30 → interval centre)
        t = datetime(int(r["Year"]), int(r["Month"]), int(r["Day"]), int(r["Hour"]), int(r["Minute"]))
        end = t + timedelta(minutes=30)                     # centre HH:30 → hour end HH+1:00
        lst = end + timedelta(hours=off)
        key_ = ((lst - timedelta(days=1)).date(), 24) if lst.hour == 0 else (lst.date(), lst.hour)
        out[key_] = float(r["GHI"])
    return out, {k: v for k, v in hdr.items() if k.lower().startswith("x-ratelimit")}


def monthly_pairs(days, other):
    acc = defaultdict(lambda: [0, 0.0, 0.0])        # n days, sum crn MJ, sum other MJ
    for d, hs in days.items():
        if not all((d, h) in other for h in range(1, 25)):
            continue
        a = sum(hs.values()) * 3600 / 1e6
        b = sum(other[(d, h)] for h in range(1, 25)) * 3600 / 1e6
        m = acc[d.strftime("%Y-%m")]
        m[0] += 1; m[1] += a; m[2] += b
    return {k: [v[0], round(v[1], 2), round(v[2], 2)] for k, v in sorted(acc.items())}


NS_LOCK = threading.Lock()


def one(i, s, a, today, end, nsrdb_pick):
    vals, off = {}, None
    for y in range(2025, today.year + 1):
        v, o = crn_hourly(s, y)
        vals.update(v)
        off = off if off is not None else o
    if off is None:
        return None, f"{s['file']}: no hourly02 file"
    days = {d: hs for d, hs in complete_days(vals).items() if GOES_START <= d <= end}
    om = om_hourly_lst(s, off, GOES_START, end)
    rec = dict(s, off=off, goes=monthly_pairs(days, om))
    if i in nsrdb_pick:
        v24, _ = crn_hourly(s, 2024)
        with NS_LOCK:
            ns, hdr = nsrdb_hourly_lst(s, off, 2024, a.nsrdb_key, a.nsrdb_email)
            time.sleep(1.2)
        rec["nsrdb"] = monthly_pairs(complete_days(v24), ns)
        rec["nsrdb_hdr"] = hdr
    return rec, None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--nsrdb-key", default="")
    ap.add_argument("--nsrdb-email", default="")
    ap.add_argument("--nsrdb-n", type=int, default=0)
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()

    today = datetime.now(timezone.utc).date()
    end = today - timedelta(days=2)
    stns = stations()
    print(f"{len(stns)} operational CONUS USCRN stations", flush=True)
    step = max(1, len(stns) // a.nsrdb_n) if (a.nsrdb_n and a.nsrdb_key) else 0
    pick = set(range(0, len(stns), step)) if step else set()
    pick = set(sorted(pick)[:a.nsrdb_n])
    res, log = [], []
    with ThreadPoolExecutor(max_workers=a.workers) as ex:
        futs = {ex.submit(one, i, s, a, today, end, pick): s for i, s in enumerate(stns)}
        for k, f in enumerate(as_completed(futs)):
            try:
                rec, err = f.result()
            except Exception as e:
                rec, err = None, f"{futs[f]['file']}: {e}"
            if rec:
                res.append(rec)
            if err:
                log.append(err)
            print(f"[{k+1}/{len(stns)}] {futs[f]['file']} {'ok' if rec else err}", flush=True)
            if (k + 1) % 20 == 0:
                json.dump({"generated": today.isoformat(), "stations": res, "log": log, "partial": True}, open(a.out, "w"))
    json.dump({"generated": today.isoformat(), "stations": res, "log": log}, open(a.out, "w"))


if __name__ == "__main__":
    main()
