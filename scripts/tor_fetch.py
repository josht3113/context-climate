#!/usr/bin/env python3
"""Tornado data job.

  tracks   newest SPC "actual tornadoes" CSV -> public/tornado-tracks.json (via fetch_tornado_data.build).
           Rewrites the file only when the records differ. Runs every time.
  era5     ERA5 monthly averaged reanalysis, 1991-2020 mean for each calendar month over the US:
           2 m dew point, 250 hPa u/v wind -> data/tornado/*.bin + manifest.json.
           One-off; runs while scripts/tor_config.json has stage "era5". Needs CDSAPI_KEY.

Grids: 0.5 deg, 20-55 N, 130-60 W, north first, west first. int16, value x 100 (deg C, m/s).
"""
import datetime, glob, json, os, sys, time, zipfile
import numpy as np
import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_tornado_data as ftd

OUT = "data/tornado"
os.makedirs(OUT, exist_ok=True)
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (contextclimate-tornado/1.0; +https://contextclimate.io)"
LOG = []


def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)


def tracks():
    now = datetime.datetime.utcnow().year
    text = url = None
    for yr in range(now, now - 7, -1):
        u = f"https://www.spc.noaa.gov/wcm/data/1950-{yr}_actual_tornadoes.csv"
        try:
            r = S.get(u, timeout=120)
            if r.status_code == 200 and r.text.lstrip().startswith("om,"):
                text, url = r.text, u; break
            log("  no", u, r.status_code)
        except Exception as e:
            log("  err", u, e)
    if text is None:
        raise RuntimeError("no SPC actual_tornadoes CSV found")
    log("SPC", url, len(text), "bytes")
    # tolerate the odd malformed row (e.g. non-numeric event ids) instead of failing the whole file
    import csv, io, re
    rows = list(csv.DictReader(io.StringIO(text))); good = []; bad = 0
    for row in rows:
        m = re.match(r"\d+", row.get("om", "") or "")
        row["om"] = m.group() if m else "0"
        try:
            int(row["yr"]); int(row["mo"]); int(row["dy"]); int(row["mag"]); int(row["fc"]); float(row["slat"]); float(row["slon"])
            good.append(row)
        except Exception:
            bad += 1
    log("rows", len(rows), "skipped", bad)
    buf = io.StringIO(); w = csv.DictWriter(buf, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(good)
    tmp = "/tmp/tornado-tracks.json"
    ftd.build(buf.getvalue(), tmp)
    new = json.load(open(tmp))
    new["source_file"] = url.rsplit("/", 1)[1]
    meta = {"coverage_start": new["coverage_start"], "coverage_end": new["coverage_end"], "record_count": new["record_count"]}
    with open("src/data/tornadoMeta.json", "w") as f:               # read by the hub cards and page footers
        json.dump(meta, f, indent=1); f.write("\n")
    dst = "public/tornado-tracks.json"
    old = json.load(open(dst)) if os.path.exists(dst) else {}
    if old.get("records") == new["records"]:
        log("tracks unchanged", new["coverage_end"], new["record_count"]); return
    json.dump(new, open(dst, "w"), separators=(",", ":"))
    log("tracks written", new["coverage_start"], new["coverage_end"], new["record_count"], new["mag_counts"])


LAT1, LON0, LAT0, LON1 = 55, -130, 20, -60


def nc_files(target):
    if zipfile.is_zipfile(target):
        out = target + ".d"; os.makedirs(out, exist_ok=True)
        with zipfile.ZipFile(target) as z: z.extractall(out)
        return sorted(glob.glob(os.path.join(out, "**", "*.nc"), recursive=True))
    return [target]


def climo(target, names):
    from netCDF4 import Dataset
    out = {}
    for p in nc_files(target):
        ds = Dataset(p)
        lat = np.array(ds["latitude"][:], float); lon = np.array(ds["longitude"][:], float)
        tk = "valid_time" if "valid_time" in ds.variables else "time"
        tv = ds[tk]
        import netCDF4
        dates = netCDF4.num2date(tv[:], tv.units, only_use_cftime_datetimes=False)
        months = np.array([d.month for d in dates])
        for n in names:
            if n not in ds.variables: continue
            a = np.ma.filled(ds[n][:].astype(float), np.nan)
            a = a.reshape(a.shape[0], a.shape[-2], a.shape[-1])
            m = np.stack([np.nanmean(a[months == k], axis=0) for k in range(1, 13)])
            if lat[0] < lat[-1]: m = m[:, ::-1]; lat_o = lat[::-1]
            else: lat_o = lat
            out[n] = (m, lat_o, lon, int((months == 1).sum()))
        ds.close()
    return out


def era5():
    import cdsapi
    key = os.environ.get("CDSAPI_KEY")
    if not key: raise RuntimeError("CDSAPI_KEY is not set")
    c = cdsapi.Client(url=os.environ.get("CDSAPI_URL", "https://cds.climate.copernicus.eu/api"), key=key,
                      quiet=True, progress=False)
    base = {"product_type": ["monthly_averaged_reanalysis"], "year": [str(y) for y in range(1991, 2021)],
            "month": ["%02d" % m for m in range(1, 13)], "time": ["00:00"], "grid": ["0.5", "0.5"],
            "area": [LAT1, LON0, LAT0, LON1], "data_format": "netcdf", "download_format": "unarchived"}
    man = {"grid": {"lat_first": LAT1, "lon_first": LON0, "d": 0.5}, "period": "1991-2020",
           "source": "ERA5 monthly averaged reanalysis (Copernicus C3S)", "fields": {}}
    c.retrieve("reanalysis-era5-single-levels-monthly-means",
               dict(base, variable=["2m_dewpoint_temperature"]), "/tmp/tor_sfc.nc")
    c.retrieve("reanalysis-era5-pressure-levels-monthly-means",
               dict(base, variable=["u_component_of_wind", "v_component_of_wind"], pressure_level=["250"]),
               "/tmp/tor_250.nc")
    res = {}
    res.update(climo("/tmp/tor_sfc.nc", ["d2m"]))
    res.update(climo("/tmp/tor_250.nc", ["u", "v"]))
    for n, (m, lat, lon, ny) in res.items():
        if n == "d2m": m = m - 273.15
        fn = {"d2m": "era5_d2m.bin", "u": "era5_u250.bin", "v": "era5_v250.bin"}[n]
        np.round(m * 100).astype(np.int16).tofile(os.path.join(OUT, fn))
        man["fields"][n] = {"file": fn, "shape": list(m.shape), "lat0": float(lat[0]), "lat1": float(lat[-1]),
                            "lon0": float(lon[0]), "lon1": float(lon[-1]), "years": ny,
                            "min": float(np.nanmin(m)), "max": float(np.nanmax(m))}
        log("ERA5", n, m.shape, lat[0], lat[-1], lon[0], lon[-1], ny, "yr")
    json.dump(man, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)


if __name__ == "__main__":
    stage = json.load(open("scripts/tor_config.json"))["stage"]
    ok = True
    try: tracks()
    except Exception as e: log("TRACKS FAILED", repr(e)); ok = False
    if stage == "era5":
        try: era5()
        except Exception as e: log("ERA5 FAILED", repr(e)); ok = False
    open(os.path.join(OUT, "fetch.log"), "w").write("\n".join(LOG) + "\n")
    sys.exit(0 if ok else 1)
