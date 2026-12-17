// One page, six chapters: ?ch=1..6 picks the chapter module; each renders t in chapter-local seconds.
const q = new URLSearchParams(location.search);
const ch = +(q.get('ch') || 1);
const TL = await (await fetch('timeline.json')).json();
const C = TL.chapters[ch - 1];
const fam = ['PlexSans', 'JBM', 'PM', 'BC', 'Jost', 'Limelight', 'Poiret', 'Italiana', 'Josefin'];
await Promise.all(fam.flatMap(f => [300, 400, 600].map(w => document.fonts.load(`${w} 40px ${f}`))));
const L = id => C.lines.find(x => x.id === id);
const ctx = { TL, C, L, W: 1920, H: 1080, q };
const mod = await import(`./ch/${C.name}.js`);
await mod.init(ctx);
window.DUR = C.dur;
window.render = t => mod.render(Math.max(0, Math.min(C.dur - 1e-4, t)));
window.TEXTS = t => (mod.texts ? mod.texts(t) : []);
window.EV = (mod.events ? mod.events() : []).map(e => ({ ...e, ch }));
window.render(+(q.get('t') || 0));
window.READY = true;
