#!/usr/bin/env python3
"""
Solar Output — monthly calibration factors from the USCRN referee.

Input: scripts/solar_referee.py output (per-station monthly sums of matched
complete days, in MJ/m²: [n_days, uscrn, product]).

Output (public/data/solar-ground/calibration.json):
  month   12 factors that scale GOES-19 (Open-Meteo) daily energy to the
          USCRN pyranometer level: Σ USCRN / Σ GOES over all stations and
          years for that calendar month (ratio of sums, so sunny days weigh
          by their energy)
  nsrdb   the same for NSRDB (2024 sample stations), for reference; the tool
          applies it to the typical-day baseline so both sides share a level
  stats   per-month n days, n stations, station-ratio 10th/50th/90th pct

Months with fewer than 300 matched station-days fall back to the annual
factor.

harmonize  12 factors that bring GOES-19 to the NSRDB level, so live days
           and the NSRDB typical-day baseline compare like with like:
           (USCRN/GOES)_month ÷ (USCRN/NSRDB)_month (annual NSRDB factor
           where a month has < 900 NSRDB station-days). USCRN serves as the
           common yardstick; its absolute level is not imposed.

Usage: python3 scripts/solar_calibration.py REFEREE.json OUT.json
"""
import json, sys
from datetime import date


def pct(v, q):
    v = sorted(v)
    if not v:
        return None
    k = (len(v) - 1) * q; f = int(k); c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def factors(stations, key):
    acc = [[0, 0.0, 0.0, set(), []] for _ in range(12)]
    tot = [0, 0.0, 0.0]
    for s in stations:
        for ym, (n, crn, prod) in (s.get(key) or {}).items():
            if n < 5 or prod <= 0:
                continue
            m = int(ym[5:7]) - 1
            a = acc[m]; a[0] += n; a[1] += crn; a[2] += prod; a[3].add(s["wban"]); a[4].append(crn / prod)
            tot[0] += n; tot[1] += crn; tot[2] += prod
    if tot[2] == 0:
        return None
    ann = tot[1] / tot[2]
    out, stats = [], []
    for a in acc:
        f = a[1] / a[2] if a[0] >= 300 and a[2] > 0 else ann
        out.append(round(f, 4))
        stats.append({"days": a[0], "stations": len(a[3]),
                      "station_ratio_p10_p50_p90": [round(x, 3) if x else None for x in (pct(a[4], .1), pct(a[4], .5), pct(a[4], .9))]})
    return {"annual": round(ann, 4), "month": out, "stats": stats, "days": tot[0]}


def main():
    ref = json.load(open(sys.argv[1]))
    st = ref["stations"]
    g = factors(st, "goes")
    if not g or g["days"] < 3000:
        sys.exit(f"ERROR: too few matched days ({g and g['days']}); not writing")
    n = factors(st, "nsrdb")
    out = {
        "generated": date.today().isoformat(),
        "label": f"{len([s for s in st if s.get('goes')])} USCRN stations",
        "month": g["month"], "annual": g["annual"], "stats": g["stats"], "days": g["days"],
        "nsrdb": n and {"month": n["month"], "annual": n["annual"], "days": n["days"],
                        "month_days": [s["days"] for s in n["stats"]]},
        "harmonize": [round(g["month"][m] / (n["month"][m] if n and n["stats"][m]["days"] >= 900 else n["annual"]), 4) for m in range(12)] if n else None,
        "method": "Σ USCRN / Σ satellite daily energy on matched complete local-standard-time days, by calendar month",
    }
    json.dump(out, open(sys.argv[2], "w"), indent=1)
    print(json.dumps({k: out[k] for k in ("label", "annual", "month", "days")}))
    if n:
        print("nsrdb", n["annual"], n["month"], n["days"])


if __name__ == "__main__":
    main()
