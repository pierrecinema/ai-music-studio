"""Makes the two recorded drum kits of the app (apps/desktop/resources/drums) from their free sources.

    python drum-kits.py <folder of karoryfer.big-rusty-drums> <folder of virtuosity_drums> <output folder>

Sources, both CC0 1.0 (public domain):
  rock  https://github.com/sfzinstruments/karoryfer.big-rusty-drums   (Karoryfer Samples)
  jazz  https://github.com/sfzinstruments/virtuosity_drums            (Versilian Studios)

Every hit is mixed from its microphones, equalised for its drum, brought to one loudness per layer, its peak rounded off
a little (tape-like), its ringing shortened (the kits are dry: room is added in the Studio), cut to its length and written as Ogg Vorbis. File name: <GM key>_<layer>_<take>.ogg, layers from soft to hard. The levels
between the drums are in the files; how loud a layer plays is up to the player (audio/soundbank.ts, recordedKit).
Needs numpy, soundfile and ffmpeg.
"""
import glob
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import soundfile as sf

SR = 44100
# per drum: equaliser, length in seconds, layers, takes
EQ = {
    'kick': 'highpass=f=32,equalizer=f=58:t=q:w=1.1:g=1,equalizer=f=330:t=q:w=.9:g=-6,equalizer=f=3800:t=q:w=.9:g=9,treble=g=5:f=8000',
    'snare': 'highpass=f=95,equalizer=f=210:t=q:w=1.2:g=2,equalizer=f=520:t=q:w=1:g=-3,equalizer=f=4200:t=q:w=.8:g=6,treble=g=8:f=8500',
    'tom': 'highpass=f=60,equalizer=f=400:t=q:w=1:g=-5,equalizer=f=4000:t=q:w=1:g=6',
    'hat': 'highpass=f=350,treble=g=5:f=7500',
    'cymbal': 'highpass=f=280,treble=g=5:f=7500',
}
# extra decay from 50 ms after the hit, in dB per second: a dry drum without the room of the recording
DAMP = {'kick': 90, 'snare': 60, 'tom': 32, 'hat': 45, 'cymbal': 0}
# GM key: (family, level, seconds, layers, takes)
KEYS = {
    36: ('kick', .95, .8, 5, 3), 38: ('snare', .95, .8, 5, 4), 40: ('snare', 1, .8, 4, 3), 37: ('snare', .5, .5, 3, 2),
    42: ('hat', .42, .4, 5, 4), 44: ('hat', .26, .4, 3, 3), 46: ('hat', .46, 1.5, 4, 2),
    51: ('cymbal', .36, 2.2, 4, 3), 53: ('cymbal', .4, 2.2, 3, 2), 49: ('cymbal', .62, 3.2, 3, 2), 57: ('cymbal', .62, 3.2, 3, 2),
    41: ('tom', .8, 1.4, 4, 2), 45: ('tom', .8, 1.2, 4, 2), 48: ('tom', .8, 1.1, 4, 2),
}


def rock(root):
    d = lambda folder, mics: [(f'{root}/Samples/{folder}/{m}/', g) for m, g in mics.items()]
    hat, ride, tom = (lambda a: d('hihat_14/' + a, {'cl': .8, 'oh': .6})), (lambda a: d('ride_22/' + a, {'cl': .7, 'oh': .8})), (lambda n: d(f'tom_{n}/center', {'cl': 1, 'oh': .3}))
    return {
        36: d('kick_24/kick', {'kick': 1, 'oh': .2}), 38: d('snare_14/center', {'top': 1, 'btm': .8, 'oh': .4}),
        40: d('snare_14/rimshot', {'top': 1, 'btm': .8, 'oh': .4}), 37: d('snare_14/sidestick', {'top': 1, 'btm': .3, 'oh': .4}),
        42: hat('tc'), 44: hat('chik'), 46: hat('open'), 51: ride('rd'), 53: ride('bl'),
        49: d('crash_17/cr', {'cl': .5, 'oh': 1}), 57: d('crash_sizzle_17/cr', {'cl': .5, 'oh': 1}), 41: tom(18), 45: tom(15), 48: tom(14),
    }


def jazz(root):
    v = lambda name, mics: [(f'{root}/Samples/{m}/{name.split("/")[0]}/{m}_{name.split("/")[1]}_', g) for m, g in mics.items()]
    far, near = {'oh': 1}, {'snaremic': 1, 'oh': .5}                         # without the room microphones
    return {
        36: v('kick/kick_snon', {'kickmic': 1, 'oh': .4}), 38: v('snare/snare_center', near), 40: v('snare/snare_rimshot', near),
        37: v('snare/snare_crossstick', near), 42: v('hh/hh_closed', far), 44: v('hh/hh_pedal', far), 46: v('hh/hh_open', far),
        51: v('ride/ride_ride', far), 53: v('ride/ride_bell', far), 49: v('crash/crash_crash', far), 57: None,
        41: v('ltom/ltom_center', far), 45: None, 48: v('htom/htom_center', far),
    }


def load(path):
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    x = x[:int(3.5 * sr)]
    x = x if x.shape[1] == 2 else np.repeat(x, 2, 1)
    if sr != SR:
        n = int(len(x) * SR / sr)
        t = np.arange(n) * sr / SR
        x = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1).astype('f4')
    return x


def layers(mics):
    """the hits of one drum: [[take, ...], ...] from soft to hard, the microphones mixed"""
    found = []
    for prefix, gain in mics:
        by = {}
        for f in sorted(glob.glob(prefix + '*.flac')):
            m = re.search(r'vl(\d+)', os.path.basename(f))
            if m:
                by.setdefault(int(m.group(1)), []).append(f)
        found.append((by, gain))
    out = []
    for vl in sorted(found[0][0]):
        takes = []
        for r in range(len(found[0][0][vl])):
            parts = [load(by[vl][r % len(by[vl])]) * g for by, g in found if vl in by]
            mix = np.zeros((max(map(len, parts)), 2), 'f4')
            for x in parts:
                mix[:len(x)] += x
            takes.append(mix)
        out.append(takes)
    out.sort(key=lambda takes: np.mean([np.sqrt((x[:4410] ** 2).mean()) for x in takes]))
    return out


def ffmpeg(x, filters):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', filters, '-f', 'f32le', '-'],
                       input=x.astype('f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, 'f4').reshape(-1, 2).copy()


def start_of(x):
    """the hit starts at once: silence before it is cut (2 ms stay)"""
    a = np.abs(x).max(1)
    return max(0, int(np.argmax(a > a.max() * .06)) - int(.002 * SR))


def make(kit, out):
    os.makedirs(out, exist_ok=True)

    def one(item):
        key, mics = item
        if not mics:
            return
        family, level, seconds, n_layers, n_takes = KEYS[key]
        all_layers = layers(mics)
        pick = sorted({round(i * (len(all_layers) - 1) / max(1, n_layers - 1)) for i in range(n_layers)})
        for li, i in enumerate(pick):
            takes = [ffmpeg(x[start_of(x):][:int(seconds * SR)], EQ[family]) for x in all_layers[i][:n_takes]]
            peak = np.mean([np.abs(x).max() for x in takes])
            for ti, x in enumerate(takes):
                x = np.tanh(x / peak * 1.5) / np.tanh(1.5) * level * .9           # rounds the peak: louder at the same peak
                after = np.maximum(0, np.arange(len(x)) / SR - .05)
                x = x * (10 ** (-(0 if key == 46 else DAMP[family]) * after / 20))[:, None]
                fade = min(len(x), int(seconds * SR * .35))
                x[-fade:] *= (np.cos(np.linspace(0, np.pi, fade)) * .5 + .5)[:, None]
                wav = f'{out}/{key}_{li + 1}_{ti + 1}.wav'
                sf.write(wav, x, SR, subtype='FLOAT')
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '5', wav[:-3] + 'ogg'], check=True)
                os.remove(wav)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, kit.items()))


if __name__ == '__main__':
    make(rock(sys.argv[1]), sys.argv[3] + '/rock')
    make(jazz(sys.argv[2]), sys.argv[3] + '/jazz')
