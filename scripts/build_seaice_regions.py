#!/usr/bin/env python3
"""Regional daily sea ice extent (NSIDC Sea Ice Index v4 regional workbooks) -> public/seaice-regions.json.

Values are NSIDC's 5-day trailing averages, stored in thousand km2 (integers) on the
366-slot template used by seaice-extent.json (Feb 29 = slot 59).

  python scripts/build_seaice_regions.py            # download and build
  python scripts/build_seaice_regions.py --local DIR  # build from workbooks already in DIR
  python scripts/build_seaice_regions.py --mask      # also (re)write the static Arctic region mask
"""
import sys, os, io, json, base64, datetime as dt
import requests, openpyxl

BASE = 'https://noaadata.apps.nsidc.org/NOAA/G02135/seaice_analysis/'
BOOKS = {'N': 'N_Sea_Ice_Index_Regional_Daily_Data_G02135_v4.0.xlsx', 'S': 'S_Sea_Ice_Index_Regional_Daily_Data_G02135_v4.0.xlsx'}
MASK = 'Arctic_region_mask_Meier_AnnGlaciol2007.msk'
# Meier et al. (2007) region codes, checked by locating each code's cells on the polar grid
REGIONS = {
    'N': [('Okhotsk', 'Sea of Okhotsk', 2), ('Bering', 'Bering Sea', 3), ('Hudson', 'Hudson Bay', 4), ('St-Lawrence', 'Gulf of St. Lawrence', 5),
          ('Baffin', 'Baffin Bay & Labrador Sea', 6), ('Greenland', 'Greenland Sea', 7), ('Barents', 'Barents Sea', 8), ('Kara', 'Kara Sea', 9),
          ('Laptev', 'Laptev Sea', 10), ('East-Siberian', 'East Siberian Sea', 11), ('Chukchi', 'Chukchi Sea', 12), ('Beaufort', 'Beaufort Sea', 13),
          ('CanadianArchipelago', 'Canadian Archipelago', 14), ('Central-Arctic', 'Central Arctic', 15)],
    # longitude sectors, degrees east (west negative)
    'S': [('Weddell', 'Weddell Sea', [-60, 20]), ('Indian', 'Indian Ocean', [20, 90]), ('Pacific', 'Western Pacific', [90, 160]),
          ('Ross', 'Ross Sea', [160, -130]), ('Bell-Amundsen', 'Bellingshausen & Amundsen Seas', [-130, -60])],
}
MONTHS = {m: i + 1 for i, m in enumerate(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'])}
MSTART = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335]


def load(name, local):
    if local:
        return open(os.path.join(local, name), 'rb').read()
    r = requests.get(BASE + name, timeout=180)
    r.raise_for_status()
    return r.content


def parse_book(blob, keys):
    wb = openpyxl.load_workbook(io.BytesIO(blob), read_only=True, data_only=True)
    out, last = {}, None
    for key in keys:
        sheet = f'{key}-Extent-km^2'
        if sheet not in wb.sheetnames:
            raise SystemExit(f'missing sheet {sheet}')
        rows = list(wb[sheet].iter_rows(values_only=True))
        years = [int(y) for y in rows[0][2:] if y is not None]
        series = {y: [None] * 366 for y in years}
        month = None
        for r in rows[1:]:
            if r[0]:
                month = MONTHS[str(r[0]).strip()]
            if month is None or r[1] is None:
                continue
            slot = MSTART[month - 1] + int(r[1]) - 1
            for y, v in zip(years, r[2:2 + len(years)]):
                if v is None or v == '' or (isinstance(v, (int, float)) and v < 0):
                    continue
                series[y][slot] = round(float(v) / 1000)
                d = dt.date(y, month, int(r[1])) if not (month == 2 and int(r[1]) == 29 and y % 4) else None
                if d and (last is None or d > last):
                    last = d
        out[key] = {str(y): a for y, a in series.items() if any(v is not None for v in a)}
    return out, last


def validate(data, last):
    if last is None or (dt.date.today() - last).days > 20:
        raise SystemExit(f'regional data stale or empty (last {last})')
    for h, regs in data.items():
        for k, ys in regs.items():
            if len(ys) < 40:
                raise SystemExit(f'{h} {k}: only {len(ys)} years')


def mask_rle(raw):
    # run-length encoding of the 304 x 448 byte grid: [value, count, value, count, ...]
    out, prev, n = [], raw[0], 0
    for b in raw:
        if b == prev:
            n += 1
        else:
            out += [prev, n]; prev, n = b, 1
    out += [prev, n]
    return out


def main():
    local = sys.argv[sys.argv.index('--local') + 1] if '--local' in sys.argv else None
    data, last = {}, None
    for h, book in BOOKS.items():
        d, l = parse_book(load(book, local), [k for k, *_ in REGIONS[h]])
        data[h] = d
        last = l if last is None or (l and l > last) else last
    validate(data, last)
    out = {
        'source': 'NSIDC Sea Ice Index v4 (G02135), regional daily extent workbooks; 5-day trailing averages',
        'source_url': BASE, 'units': 'thousand km2', 'updated_through': last.isoformat(),
        'generated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'regions': {h: [{'key': k, 'name': n, 'code': c} for k, n, c in REGIONS[h]] for h in REGIONS},
        'data': data,
    }
    json.dump(out, open('public/seaice-regions.json', 'w'), separators=(',', ':'))
    print('regions written through', last)
    if '--mask' in sys.argv:
        raw = load(MASK, local)
        if len(raw) != 304 * 448:
            raise SystemExit('unexpected mask size')
        json.dump({'source': 'NSIDC Arctic regions mask (Meier et al. 2007), 25 km polar stereographic north',
                   'cols': 304, 'rows': 448, 'x0_km': -3850, 'y0_km': 5850, 'cell_km': 25,
                   'codes': {'0': 'lake', '1': 'ocean outside the regions', '20': 'land', '21': 'coast'},
                   'rle': mask_rle(raw)}, open('public/seaice-region-mask.json', 'w'), separators=(',', ':'))
        print('mask written')


if __name__ == '__main__':
    main()
