import gzip, csv, json, numpy as np
sc = json.load(open('out/scene.json')); B = np.array(sc['basis']); sun = np.array(sc['bodies']['Sun']['p'])
PC = 3.0856775814913673e16
rows = []
with gzip.open('hyg40.csv.gz', 'rt') as f:
    for r in csv.DictReader(f):
        try: d = float(r['dist'])
        except: continue
        if not (0 < d < 3000): continue
        rows.append(r)
pos = np.array([[float(r['x']), float(r['y']), float(r['z'])] for r in rows])
enu = (B @ pos.T).T            # pc, relative to Sun
absm = np.array([float(r['absmag']) for r in rows])
ci = np.array([float(r['ci']) if r['ci'] not in ('', None) else 0.65 for r in rows])
order = np.argsort(np.linalg.norm(pos, axis=1)); enu, absm, ci = enu[order], absm[order], ci[order]; rows = [rows[i] for i in order]
n = len(rows); print('stars', n)
buf = np.zeros((n, 4), np.float32); buf[:, :3] = enu; buf[:, 3] = absm
cib = np.clip(np.round((ci + 0.4) / 2.4 * 255), 0, 255).astype(np.uint8)
open('out/stars.f32', 'wb').write(buf.tobytes()); open('out/stars_ci.u8', 'wb').write(cib.tobytes())
# named stars: nearest 25 + famous bright
fam = {'Sirius','Vega','Altair','Deneb','Polaris','Betelgeuse','Rigel','Arcturus','Capella','Aldebaran','Antares','Spica','Procyon','Canopus',"Barnard's Star",'Proxima Centauri','Rigil Kentaurus','Wolf 359','Fomalhaut','Regulus','Pollux','Castor'}
names = []
for i, r in enumerate(rows):
    nm = r['proper']
    if (i < 30 and nm) or nm in fam:
        names.append({'i': i, 'n': nm, 'd_ly': round(float(r['dist']) * 3.26156, 2)})
json.dump(names, open('out/star_names.json', 'w'))
print(len(names), names[:12])
