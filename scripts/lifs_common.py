"""Long Island from Space — shared constants for the one-off imagery jobs."""
import json, os

CFG = json.load(open(os.path.join(os.path.dirname(__file__), "lifs_config.json")))

# Island frame (MODIS, EPSG:4326)
LON0, LON1, LAT0, LAT1 = -74.15, -71.75, 40.35, 41.45

# Rough outline separating Long Island (incl. Brooklyn/Queens) from the mainland,
# Manhattan and Staten Island. Used together with a data-derived land mask.
LI_POLY = [(-74.045, 40.50), (-74.04, 40.69), (-73.975, 40.71), (-73.94, 40.78),
           (-73.915, 40.80), (-73.80, 40.815), (-73.78, 40.83), (-73.70, 40.90),
           (-73.50, 40.98), (-73.00, 41.07), (-72.60, 41.10), (-72.30, 41.22),
           (-71.80, 41.22), (-71.80, 40.50)]

# Zoom sites: id, name, center lat, lon. Box is 14 km x 8 km at 10 m.
SITES = [
    ("city", "Brooklyn & Queens", 40.680, -73.900),
    ("northshore", "North Shore: Oyster Bay to Lloyd Neck", 40.895, -73.485),
    ("marsh", "Great South Bay marshes", 40.645, -73.330),
    ("ronkonkoma", "Lake Ronkonkoma", 40.830, -73.120),
    ("pinebarrens", "Central Pine Barrens", 40.870, -72.710),
    ("northfork", "North Fork farms and vineyards", 41.010, -72.490),
    ("montauk", "Montauk", 41.050, -71.920),
]
SITE_W_M, SITE_H_M = 14000, 8000


def in_poly(lon, lat, poly=LI_POLY):
    """Vectorised point-in-polygon (numpy arrays in, bool array out)."""
    import numpy as np
    lon = np.asarray(lon, float); lat = np.asarray(lat, float)
    inside = np.zeros(lon.shape, bool)
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
        cond = ((y1 > lat) != (y2 > lat))
        with np.errstate(divide="ignore", invalid="ignore"):
            xint = (x2 - x1) * (lat - y1) / (y2 - y1) + x1
        inside ^= cond & (lon < xint)
    return inside
