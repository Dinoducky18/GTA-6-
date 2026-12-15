# Runs the game's own speech model (KittenTTS 2 Nano, web/assets/voices/, Apache-2.0) on a list of prepared lines, as
# src/audio/neuralvoice/nv-worker.js nvRun does in the browser: the same style mix, speed, trimming and fades.
#   python3 -I run_model.py <jobs.json> <model.onnx> <voices.bin> <out folder>
# jobs.json: { rows, dim, jobs: [{ name, ids: [...], a, b, w, speed }] } -> <out>/<name>.raw (16-bit mono, 24 kHz)
# Offline only: no network. Each job is written once; a .raw already there is kept (the bake can be stopped and resumed).
import json, os, sys
import numpy as np
import onnxruntime as ort

jobs_path, model, voices_path, out = sys.argv[1:5]
spec = json.load(open(jobs_path))
rows, dim = spec['rows'], spec['dim']
vb = np.fromfile(voices_path, dtype=np.float16).astype(np.float32)
n_voices = vb.size // (rows * dim)
vb = vb.reshape(n_voices, rows, dim)
so = ort.SessionOptions(); so.intra_op_num_threads = int(os.environ.get('NV_THREADS', '3'))
sess = ort.InferenceSession(model, so)
os.makedirs(out, exist_ok=True)
done = 0
for j in spec['jobs']:
    path = os.path.join(out, j['name'] + '.raw')
    if os.path.exists(path): continue
    ids = np.array([j['ids']], dtype=np.int64)
    n = ids.shape[1]; row = min(n - 1, rows - 1)
    style = (vb[j['a'], row] * (1 - j['w']) + vb[j['b'], row] * j['w']).astype(np.float32)[None, :]
    wav, dur = sess.run(None, {'input_ids': ids, 'style': style, 'speed': np.array([j['speed']], dtype=np.float32)})
    wav = wav.reshape(-1); dur = dur.reshape(-1).astype(np.int64)
    total = int(dur.sum()); spf = max(1, round(wav.size / max(1, total)))
    lead = max(0, int(dur[0]) - 1) * spf; trail = max(0, int(dur[-1]) - 1) * spf
    if lead + trail + spf < wav.size: wav = wav[lead:wav.size - trail]
    L = wav.size; fade = min(120, L >> 3)
    if fade:
        wav[:fade] *= np.arange(fade) / fade
        wav[L - fade:] *= (np.arange(fade)[::-1]) / fade
    np.clip(np.round(wav * 32767), -32767, 32767).astype(np.int16).tofile(path)
    done += 1
    if done % 50 == 0: print(f'  {done} lines made', flush=True)
print(f'made {done} lines', flush=True)
