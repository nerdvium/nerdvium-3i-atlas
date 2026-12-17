# HANDOFF — "The Visitor: 3I/ATLAS" (Nerdvium YouTube film)

The user speaks Turkish; talk to them in Turkish. The film is in **English**.

## Brief (agreed with the user)
- Channel: Nerdvium (science). Logo: `assets/brand/nerdvium.jpg` (user's own, 447 px JPG).
- ~10 minutes, 1920×1080, 24 fps, rendered so the user's PC (GTX 1650) can manage; no 4K.
- Five chapters, five Lemo-Opuscar styles (library: github.com/lemomo-ai/lemo-opuscar, skill "lemo-opuscar"):
  1 Radar Sweep Documentary (`dark-documentary`) · 2 Satellite Briefing (`satellite-briefing`) · 3 LiDAR Survey (`lidar-survey`) · 4 Scale Zoom Explainer (`flat-space-explainer`) · 5 Archive Light Table (`archive-lighttable`) · outro Art Deco (`art-deco`) with the Nerdvium logo; narrator says "like and subscribe" in an elegant way.
- Each style must serve what that chapter says; calm documentary pacing, no over-the-top effects, full music + sound design.
- Narrator: realistic human voice, NOT Microsoft/edge-tts. Chosen: **Chatterbox (Resemble AI, MIT)**, local GPU; timbre reference `voice/ref/narrator_ref.wav` (a Kokoro am_michael clip). Script: `voice/chatter.py`, lines: `voice/lines.json` (`say` = spoken form).
- Subtitles: `.srt` only (not burned in). No storyboard review requested.

## Files
- `TREATMENT.md` — structures, arc, full shot list, narration, cue map (D dorian, 72 BPM), sound table. **Read first.**
- `FACTS.md` — every claim with sources.
- `timeline.json` ← `tools/timeline.py .` (line timings from `voice/out/dur.json`, estimates until the voice exists; chapters padded to whole bars).
- `index.html` + `main.js` — one page; `?ch=1..6` loads `ch/<name>.js` (radar, satellite, lidar, scale, archive, outro).
- `ch/common.js` shared helpers; `ch/radar.js` **Chapter 1 done (first pass, stills checked)**; `ch/satengine.js` = copy of the satellite demo's camera/projection engine (to reuse `makeCamera/project/unproject`).
- Data (all ready):
  - `assets/ch2/` Blue Marble (world, chile, arizona) + Landsat plates `hurtado` (Río Hurtado valley), `site` (El Sauce Observatory, 30.4725 S 70.7631 W, ATLAS-CHL W68), `azmid` (Meteor Crater region); `plates.json` has bboxes, sources, points (El Sauce, crater, Haleakalā, Mauna Loa, Sutherland).
  - `assets/ch3/` Meteor Crater from USGS 3DEP lidar (AZ_NorthEast_3_D23): `points.bin` (4.5 M pts; header u32 N, then N×3 u16 x,y (0.05 m, offset −1400 m), z (0.01 m, offset z0=1540 m), then N bytes class (0 ground/1 other), N intensity, N seed), `dem.bin` (f32 header [W,res,x0,y0] + W×W heights − z0), `facts.json` (measured: rim-to-rim 1,196 m, depth 169 m below rim, W–E profile), `naip.jpg` (USDA NAIP 2023, 0.3 m, same 2.6 km box centred on the crater).
  - `assets/ch5/raw/` Hubble 3I/ATLAS 21 Jul 2025 (`hubble_3i.tif`, credit "NASA, ESA, David Jewitt (UCLA); Image Processing: Joseph DePasquale (STScI)"), Hubble 3I/ATLAS 30 Nov 2025 (`hubble_3i_nov.png`), Webb NIRSpec maps 6 Aug 2025 (`webb_3i.png`, "NASA/James Webb Space Telescope"), ʻOumuamua deep image (`oumuamua_eso1737d.jpg`, "ESO/K. Meech et al.", CC BY 4.0), 2I/Borisov Hubble 12 Oct 2019 (`borisov_heic1918a.jpg`, NASA/ESA, D. Jewitt, CC BY 4.0), Halley 1910 glass plate (`halley1910_harvard.jpg`, Harvard College Observatory, public domain, Wikimedia Commons).
- `data-tools/` scripts that rebuilt the data (`crater.py`, `sat_fetch.py`, `fetch_ept.py`, `load.py`).

## Left to do
1. Wait for/finish the voice (`voice/out/*.wav`), run `core/tts/asr_check.py voice/lines.json voice/out --lang en` (put Whisper's spelling in an `asr` field where needed), then `python tools/timeline.py .`.
2. Write `ch/satellite.js` (WebGL2 globe, nested plates, analyst grey, dive to Río Hurtado, "one pixel = 30 m" on `site`, three more reticles, whip pan to Arizona ending on the NAIP crater plate — the same frame Ch3 opens on).
3. `ch/lidar.js` (three.js points + surface; photo-to-points, condense, section 1.2 km / ~170 m, 30–50 m impactor at true scale, near-silence, "No. 270 million km").
4. `ch/scale.js` (flat SVG/canvas; guide "Dome", closed vs open orbits, e ≈ 6.1, Mars/perihelion/Jupiter, Sagittarius, thick disk ≥ 7 Gyr, ribbon summary).
5. `ch/archive.js` (light table, loupe, the five objects above, negative→positive on the 1910 plate, table switches off leaving 3I/ATLAS glowing).
6. `ch/outro.js` (Art Deco: gold point → Nerdvium seal unfolds, counted-light NERDVIUM, LIKE · SUBSCRIBE medallions, ends on the original logo).
7. Score + foley + mix (`mix.py`, events from each chapter's `window.EV`), render each chapter (`node core/render/video.mjs <project> --q 'ch=N' --out out/chN.mp4`), concat, `mux.sh`, `.srt`, `CREDITS`, `poster.jpg`, checks (DIRECTOR.md §11).
