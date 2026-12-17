"""Chatterbox (Resemble AI, MIT) narration.
usage: chatter.py lines.json out_dir [ids...] [--seed N]
Reads "say" (spoken form) per line; voice timbre from voice/ref/narrator_ref.wav (a Kokoro am_michael clip, Apache-2.0).
Writes out_dir/<id>.wav (trimmed, 24 kHz) and out_dir/dur.json (merged)."""
import json, os, sys
import numpy as np, torch, soundfile as sf
from chatterbox.tts import ChatterboxTTS
args = [a for a in sys.argv[1:] if not a.startswith('--')]
seed = int(sys.argv[sys.argv.index('--seed') + 1]) if '--seed' in sys.argv else 1
if '--seed' in sys.argv: args.remove(str(seed))
lines = json.load(open(args[0], encoding='utf-8')); out = args[1]; only = set(args[2:])
os.makedirs(out, exist_ok=True)
dev = 'cuda' if torch.cuda.is_available() else 'cpu'
m = ChatterboxTTS.from_pretrained(device=dev)
ref = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ref', 'narrator_ref.wav')
dp = os.path.join(out, 'dur.json'); dur = json.load(open(dp)) if os.path.exists(dp) else {}
for L in lines:
    if only and L['id'] not in only: continue
    torch.manual_seed(seed + hash(L['id']) % 1000)
    wav = m.generate(L.get('say', L['text']), audio_prompt_path=ref, exaggeration=L.get('exag', 0.42), cfg_weight=L.get('cfg', 0.45), temperature=0.7)
    a = wav.squeeze(0).cpu().numpy().astype(np.float32); sr = m.sr
    env = np.convolve(np.abs(a), np.ones(240) / 240, 'same'); nz = np.where(env > 0.008)[0]
    if len(nz): a = a[max(0, nz[0] - int(.04 * sr)): nz[-1] + int(.12 * sr)]
    sf.write(os.path.join(out, f"{L['id']}.wav"), a, sr); dur[L['id']] = round(len(a) / sr, 3)
    print(L['id'], dur[L['id']], flush=True)
    json.dump(dur, open(dp, 'w'), indent=1)
