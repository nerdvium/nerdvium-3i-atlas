"""Meteor Crater (Arizona) from USGS 3DEP lidar (AZ_NorthEast_3_D23, public domain).
usage: crater.py <raw_ept_dir> <out_dir>
Writes out_dir/points.bin, dem.bin and facts.json (every number shown in Ch3, measured here)."""
import json, math, os, sys
import numpy as np
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator
sys.path.insert(0, os.path.dirname(__file__))
from load import load

raw, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
BOX = (-111.0375, -111.0075, 35.0150, 35.0400)
LAT0, LON0 = 35.0275, -111.0225
R = 6378137.0
def local(lon, lat):
    return ((lon - LON0) * math.cos(math.radians(LAT0)) * math.pi / 180 * R, (lat - LAT0) * math.pi / 180 * R)
d = load(raw)
m = (d["lon"] > BOX[0]) & (d["lon"] < BOX[1]) & (d["lat"] > BOX[2]) & (d["lat"] < BOX[3]) & ~np.isin(d["c"], [7, 18])
for k in d: d[k] = d[k][m]
d["x"], d["y"] = local(d["lon"], d["lat"])
HALF = 1300.0
m = (np.abs(d["x"]) < HALF) & (np.abs(d["y"]) < HALF)
for k in d: d[k] = d[k][m]
N = len(d["z"]); print("points", N)

# DTM 2 m from ground returns
RES = 2.0; W = int(2 * HALF / RES) + 1
g = d["c"] == 2
gx, gy = np.meshgrid(-HALF + np.arange(W) * RES, -HALF + np.arange(W) * RES)   # row 0 = south
# bin ground points to the grid (mean), then fill holes
ix = np.clip(np.round((d["x"][g] + HALF) / RES).astype(int), 0, W - 1)
iy = np.clip(np.round((d["y"][g] + HALF) / RES).astype(int), 0, W - 1)
s = np.zeros((W, W)); c = np.zeros((W, W))
np.add.at(s, (iy, ix), d["z"][g]); np.add.at(c, (iy, ix), 1)
z = np.where(c > 0, s / np.maximum(c, 1), np.nan)
_, (ii, jj) = ndimage.distance_transform_edt(np.isnan(z), return_indices=True)
z = ndimage.gaussian_filter(z[ii, jj], 0.7)

# crater centre: centroid of the floor (lowest 2 % within 400 m of the origin)
r0 = np.hypot(gx, gy)
inner = r0 < 400
thr = np.percentile(z[inner], 2)
fl = inner & (z <= thr + 3)
cx, cy = gx[fl].mean(), gy[fl].mean()
floor = float(np.percentile(z[inner], 0.5))
# rim crest: for 360 azimuths, the max height along the ray between 400 and 800 m
rim = []
for a in np.radians(np.arange(0, 360, 1.0)):
    rr = np.arange(350, 800, 1.0)
    px, py = cx + rr * math.cos(a), cy + rr * math.sin(a)
    h = ndimage.map_coordinates(z, [(py + HALF) / RES, (px + HALF) / RES], order=1)
    k = int(np.argmax(h)); rim.append((float(rr[k]), float(h[k]), float(px[k]), float(py[k])))
rim = np.array(rim)
diam_mean = float(2 * rim[:, 0].mean())
rim_h = float(np.median(rim[:, 1]))
# plain level: median ground 1100-1250 m from centre
pl = (r0 > 1100) & (r0 < 1250)
plain = float(np.median(z[pl]))
depth_rim = rim_h - floor
# W-E profile through the centre from raw ground returns (5 m wide strip)
st = g & (np.abs(d["y"] - cy) < 2.5) & (np.abs(d["x"] - cx) < 1200)
px = d["x"][st] - cx; pz = d["z"][st]
o = np.argsort(px); px = px[o]; pz = pz[o]
bins = np.arange(-1200, 1201, 5.0)
bi = np.digitize(px, bins)
prof = [[float(bins[i - 1] + 2.5), float(pz[bi == i].mean())] for i in range(1, len(bins)) if (bi == i).any()]
# W and E rim crest on the profile
pa = np.array(prof)
wv = pa[pa[:, 0] < 0]; ev = pa[pa[:, 0] > 0]
wr = wv[np.argmax(wv[:, 1])]; er = ev[np.argmax(ev[:, 1])]
facts = dict(center_local=[float(cx), float(cy)], floor_m=floor, rim_median_m=rim_h, plain_m=plain,
             depth_below_rim_m=float(depth_rim), depth_below_plain_m=float(plain - floor),
             diameter_mean_rim_to_rim_m=diam_mean,
             profile_we_rim_to_rim_m=float(er[0] - wr[0]), profile_w_rim=wr.tolist(), profile_e_rim=er.tolist(),
             rim=rim[::4, 2:4].round(1).tolist(), profile=prof, points=int(N),
             dataset="USGS 3DEP AZ_NorthEast_3_D23 (EPT), public domain", box=BOX, origin=[LON0, LAT0])
print({k: v for k, v in facts.items() if k not in ("rim", "profile")})

# points.bin (re-centred on the crater) — subsample to <= 4.5 M
d["x"] -= cx; d["y"] -= cy
z0 = 1540.0
rng = np.random.default_rng(7)
keep = rng.permutation(N)[: min(N, 4_500_000)]
for k in ("x", "y", "z", "c", "i"): d[k] = d[k][keep]
n = len(keep)
qx = np.round((d["x"] + 1400) / 0.05).astype("<u2"); qy = np.round((d["y"] + 1400) / 0.05).astype("<u2")
qz = np.round((d["z"] - z0) / 0.01).astype("<u2")
cls = np.where(d["c"] == 2, 0, 1).astype(np.uint8)
it = d["i"].astype(float); lo, hi = np.percentile(it, [2, 98]); qi = (np.clip((it - lo) / (hi - lo + 1e-9), 0, 1) * 255).astype(np.uint8)
seed = rng.integers(0, 256, n).astype(np.uint8)
with open(os.path.join(out, "points.bin"), "wb") as f:
    f.write(np.array([n], "<u4").tobytes())
    f.write(np.stack([qx, qy, qz], 1).astype("<u2").tobytes())
    f.write(cls.tobytes()); f.write(qi.tobytes()); f.write(seed.tobytes())
# dem.bin: 4 m grid re-centred, float32 heights minus z0, header [W, res, x0, y0]
RES2 = 4.0; W2 = int(2600 / RES2) + 1
xs = -1300 + np.arange(W2) * RES2
GX, GY = np.meshgrid(xs + cx, xs + cy)
zz = ndimage.map_coordinates(z, [(GY + HALF) / RES, (GX + HALF) / RES], order=1, mode="nearest") - z0
with open(os.path.join(out, "dem.bin"), "wb") as f:
    f.write(np.array([W2, RES2, -1300, -1300], "<f4").tobytes()); f.write(zz.astype("<f4").tobytes())
facts["z0"] = z0; facts["subsampled_points"] = int(n)
json.dump(facts, open(os.path.join(out, "facts.json"), "w"), indent=1)
print("wrote", out)
