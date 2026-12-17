"""One timeline for picture, score, mix and subtitles.
usage: python tools/timeline.py <project>
Reads voice/lines.json and voice/out/dur.json (estimates from word count until the voice exists).
PRE[id] = seconds of picture before the line starts (after the previous line ends).
Chapters are padded to whole bars (72 BPM, 4/4) so every chapter starts on a downbeat.
Writes timeline.json."""
import json, math, os, sys
P = sys.argv[1]
lines = json.load(open(os.path.join(P, 'voice/lines.json'), encoding='utf-8'))
dp = os.path.join(P, 'voice/out/dur.json')
dur = json.load(open(dp)) if os.path.exists(dp) else {}
BPM = 72; BAR = 4 * 60 / BPM
PRE = {  # breathing room before each line (s)
 'L01': 4.0, 'L02': 3.0, 'L03': 1.2, 'L04': 6.5, 'L05': 2.0, 'L06': 3.5, 'L07': 3.5, 'L08': 3.4, 'L09': 4.5, 'L10': 3.5,
 'L11': 4.0, 'L12': 2.5, 'L13': 4.0, 'L14': 3.0, 'L15': 3.5, 'L16': 5.5, 'L17': 2.0, 'L18': 4.0,
 'L19': 3.5, 'L20': 2.0, 'L21': 3.5, 'L22': 5.0, 'L23': 4.0, 'L24': 4.0, 'L25': 4.5, 'L26': 3.8, 'L27': 4.5,
 'L28': 4.0, 'L29': 3.0, 'L30': 4.0, 'L31': 4.5, 'L32': 5.0, 'L33': 4.5, 'L34': 3.5, 'L35': 6.0, 'L36': 4.0, 'L37': 4.0, 'L38': 5.0,
 'L39': 4.5, 'L40': 3.0, 'L41': 5.0, 'L42': 5.0, 'L43': 4.0, 'L44': 5.0, 'L45': 4.0, 'L46': 5.5, 'L47': 3.4, 'L48': 5.0, 'L49': 2.5, 'L50': 3.0,
 'L51': 7.0, 'L52': 2.5,
}
TAIL = {1: 6.0, 2: 6.0, 3: 6.0, 4: 6.0, 5: 6.0, 6: 9.0}   # picture after the chapter's last line
NAMES = {1: 'radar', 2: 'satellite', 3: 'lidar', 4: 'scale', 5: 'archive', 6: 'outro'}
def est(text): return round(len(text.split()) / 2.45 + 0.4, 3)
out = {'bpm': BPM, 'bar': BAR, 'chapters': [], 'estimated': [], 'lines': {}}
T = 0.0
for ch in range(1, 7):
    ls = [L for L in lines if L['ch'] == ch]
    t = 0.0; items = []
    for L in ls:
        t += PRE[L['id']]
        d = dur.get(L['id'])
        if d is None: d = est(L['say']); out['estimated'].append(L['id'])
        items.append({'id': L['id'], 't0': round(t, 3), 't1': round(t + d, 3), 'text': L['text']})
        t += d
    t += TAIL[ch]
    bars = math.ceil(t / BAR); D = round(bars * BAR, 4)
    out['chapters'].append({'ch': ch, 'name': NAMES[ch], 'start': round(T, 4), 'dur': D, 'bars': bars, 'lines': items})
    for it in items: out['lines'][it['id']] = {'ch': ch, 't0': it['t0'], 't1': it['t1'], 'g0': round(T + it['t0'], 3), 'g1': round(T + it['t1'], 3)}
    T += D
out['total'] = round(T, 3)
json.dump(out, open(os.path.join(P, 'timeline.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('total %.1f s (%d:%04.1f)' % (T, T // 60, T % 60), ' '.join('ch%d=%.1f' % (c['ch'], c['dur']) for c in out['chapters']),
      '| estimated:', len(out['estimated']))
