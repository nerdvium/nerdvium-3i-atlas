"""Plates for Ch2 (Satellite Briefing). All public domain:
  NASA Blue Marble: Next Generation via NASA GIBS (world + regions)
  USGS Landsat 8/9 Collection 2 L2 via Microsoft Planetary Computer (detail plates)
usage: sat_fetch.py <out_dir>     -> <out_dir>/<name>.jpg + plates.json, manifest.jsonl"""
import io, json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
MAN = open(os.path.join(out, "manifest.jsonl"), "a")
def get(url, data=None):
    MAN.write(json.dumps({"url": url, "t": time.time()}) + "\n"); MAN.flush()
    for k in range(5):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": "film-plates/1.0", "Content-Type": "application/json"})
            return urllib.request.urlopen(req, timeout=240).read()
        except Exception as e:
            if k == 4: raise
            time.sleep(3 + 3 * k)
WMS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
def gibs(name, w, s, e, n, W, H, T=1024):
    img = Image.new("RGB", (W, H))
    jobs = []
    for ty in range(0, H, T):
        for tx in range(0, W, T):
            tw, th = min(T, W - tx), min(T, H - ty)
            lw = w + (e - w) * tx / W; le = w + (e - w) * (tx + tw) / W
            ln = n - (n - s) * ty / H; ls = n - (n - s) * (ty + th) / H
            url = (f"{WMS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_NextGeneration&STYLES=&CRS=EPSG:4326"
                   f"&BBOX={ls},{lw},{ln},{le}&WIDTH={tw}&HEIGHT={th}&FORMAT=image/jpeg")
            jobs.append((tx, ty, url))
    with ThreadPoolExecutor(6) as ex:
        for (tx, ty, url), b in zip(jobs, ex.map(lambda j: get(j[2]), jobs)):
            img.paste(Image.open(io.BytesIO(b)).convert("RGB"), (tx, ty))
    img.save(os.path.join(out, name + ".jpg"), quality=92)
    return dict(plate=[w, s, e, n], W=W, H=H, source="NASA Blue Marble: Next Generation (NASA GIBS), public domain")
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
DATA = "https://planetarycomputer.microsoft.com/api/data/v1/item/bbox"
def landsat(name, w, s, e, n, W, H, point, dt, rescale="0,0.28"):
    body = {"collections": ["landsat-c2-l2"], "intersects": {"type": "Point", "coordinates": point}, "datetime": dt,
            "query": {"platform": {"in": ["landsat-8", "landsat-9"]}, "eo:cloud_cover": {"lt": 10}}, "limit": 50,
            "sortby": [{"field": "eo:cloud_cover", "direction": "asc"}]}
    feats = json.loads(get(STAC, json.dumps(body).encode()))["features"]
    import numpy as np
    for f in feats:
        bw, bs, be, bn = f["bbox"]
        if not (bw < w and bs < s and be > e and bn > n): continue
        url = (f"{DATA}/{w:.5f},{s:.5f},{e:.5f},{n:.5f}/{W}x{H}.jpg?collection=landsat-c2-l2&item={f['id']}"
               f"&expression=red*0.0000275-0.2;green*0.0000275-0.2;blue*0.0000275-0.2&asset_as_band=true&rescale={rescale}&resampling=nearest")
        b = get(url)
        a = np.asarray(Image.open(io.BytesIO(b)).convert("L"))
        if (a < 3).mean() < 0.001: break
    else:
        raise SystemExit(f"no clean scene covers {name}")
    open(os.path.join(out, name + ".jpg"), "wb").write(b)
    p = f["properties"]
    return dict(plate=[w, s, e, n], W=W, H=H, item=f["id"], date=p["datetime"][:10], cloud=p["eo:cloud_cover"],
                source=f"USGS Landsat ({p['platform']}) Collection 2 L2, {p['datetime'][:10]}, public domain")
P = {}
P["world"] = gibs("world", -180, -90, 180, 90, 8192, 4096)
P["chile"] = gibs("chile", -76, -36, -64, -24, 3072, 3072)
P["arizona"] = gibs("arizona", -116, 30, -106, 40, 2560, 2560)
# El Sauce Observatory, Rio Hurtado: 30.4725 S, 70.7631 W (W68 ATLAS-CHL)
X, Y = -70.7631, -30.4725
P["hurtado"] = landsat("hurtado", X - 0.16, Y - 0.14, X + 0.16, Y + 0.14, 1100, 1100, [X, Y], "2023-06-01/2025-06-30")
P["site"] = landsat("site", X - 0.018, Y - 0.0155, X + 0.018, Y + 0.0155, 1152, 1152, [X, Y], "2023-06-01/2025-06-30")
CX, CY = -111.02217, 35.02756
P["azmid"] = landsat("azmid", CX - 0.30, CY - 0.245, CX + 0.30, CY + 0.245, 1920, 1920, [CX, CY], "2024-04-01/2024-10-30", "0,0.38")
P["_points"] = {"elsauce": [X, Y], "crater": [CX, CY], "haleakala": [-156.2569, 20.7075], "maunaloa": [-155.5763, 19.5362], "sutherland": [20.8107, -32.3794]}
json.dump(P, open(os.path.join(out, "plates.json"), "w"), indent=1)
print(json.dumps({k: (v.get("source") if isinstance(v, dict) and "source" in v else v) for k, v in P.items()}, indent=1))
