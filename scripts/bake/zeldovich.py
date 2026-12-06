"""Zel'dovich-approximation particle box (periodic), BBKS spectrum (Gamma=0.21). Units: Mpc.
Output: positions (float32) of 'galaxy' tracers, sampled with probability rising with local density."""
import numpy as np
rng = np.random.default_rng(7)
N, L = 224, 600.0
k1 = 2*np.pi*np.fft.fftfreq(N, d=L/N); kz1 = 2*np.pi*np.fft.rfftfreq(N, d=L/N)
KX, KY, KZ = np.meshgrid(k1, k1, kz1, indexing='ij'); K2 = KX**2 + KY**2 + KZ**2; K = np.sqrt(K2); K2[0,0,0] = 1
h = 0.7; q = K / (0.21 * h) + 1e-12
T = np.log(1 + 2.34*q) / (2.34*q) * (1 + 3.89*q + (16.1*q)**2 + (5.46*q)**3 + (6.71*q)**4) ** -0.25
P = K * T**2 * np.exp(-(K*3.0)**2)
noise = (rng.normal(size=K.shape) + 1j*rng.normal(size=K.shape))
dk = noise * np.sqrt(P); dk[0,0,0] = 0
# displacement psi = i k / k^2 delta
psi = [np.fft.irfftn(1j*Kc/K2*dk, s=(N,N,N)) for Kc in (KX, KY, KZ)]
rms = np.sqrt(np.mean(psi[0]**2 + psi[1]**2 + psi[2]**2))
amp = 11.0 / rms
g = (np.arange(N) + 0.5) * L / N
X, Y, Z = np.meshgrid(g, g, g, indexing='ij')
pos = np.stack([X + amp*psi[0], Y + amp*psi[1], Z + amp*psi[2]], -1).reshape(-1, 3) % L
# local density via CIC-ish histogram on 2x grid
M = 150
H, _ = np.histogramdd(pos, bins=(M, M, M), range=[(0, L)]*3)
idx = np.clip((pos / L * M).astype(int), 0, M-1)
dens = H[idx[:,0], idx[:,1], idx[:,2]] / H.mean()
p = np.clip(dens, 0, None) ** 1.3; p /= np.percentile(p, 99.5)
keep = rng.uniform(size=len(p)) < np.clip(p, 0, 1) * 0.25
sel = pos[keep]
print('particles', len(pos), 'kept', len(sel), 'amp', amp)
np.save('web_box.npy', sel.astype(np.float32))
