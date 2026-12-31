"""Builds apps/desktop/src/renderer/src/lib/drum-grooves.json: passages played by real drummers.

Source: Groove MIDI Dataset v1.0.0 (Google LLC, CC BY 4.0), https://magenta.tensorflow.org/datasets/groove
  Gillick, Roberts, Engel, Eck, Bamman: "Learning to Groove with Inverse Sequence Transformations", ICML 2019.
Changes made here (CC BY asks us to name them): short passages were chosen, the pads were mapped to General MIDI keys,
the constant lead of each recording against the click was taken out, and the drums were brought to common levels.

  pip install mido
  python tools/drum-grooves/build.py <folder of the unpacked groove-v1.0.0-midionly.zip> [--show]
"""
import csv, json, math, os, statistics as st, sys
import mido

OUT = os.path.join(os.path.dirname(__file__), '../../apps/desktop/src/renderer/src/lib/drum-grooves.json')
# the pads of the electronic kit -> the keys of our drum kits
PADS = {22: 42, 26: 46, 40: 38, 48: 50, 45: 47, 43: 41, 58: 41, 55: 49, 57: 49, 52: 49, 59: 51}
KIND = {36: 'k', 38: 's', 37: 'x', 42: 'h', 44: 'p', 46: 'o', 51: 'r', 53: 'r', 49: 'c', 50: 't', 47: 't', 41: 't'}
KEYS = [36, 38, 37, 42, 44, 46, 51, 53, 49, 50, 47, 41]
# our style: (styles of the dataset, best first), tempo, what the beat must have, how many takes at most
STYLES = {
    'rock': (['rock', 'rock/indie', 'rock/groove8'], 120, 'back', 12),
    'pop': (['pop', 'pop/groove7', 'soul/motown', 'soul/groove9', 'soul/groove10', 'soul', 'rock/indie', 'funk/rock'], 112, 'back', 10),
    'hiphop': (['hiphop', 'hiphop/groove6', 'soul/groove3'], 90, 'back', 10),
    'funk': (['funk', 'funk/groove2', 'funk/groove5', 'neworleans/funk', 'jazz/funk'], 100, 'back', 12),
    'disco': (['dance/disco'], 122, 'four', 8),
    'ballad': (['pop/soft', 'rock', 'rock/indie', 'rock/groove8', 'soul/groove4', 'soul'], 72, 'back', 8),
    'jazz': (['jazz/swing', 'jazz', 'jazz/mediumfast'], 132, 'ride', 10),
    'bossa': (['latin/brazilian-bossa'], 127, '', 8),
    'reggae': (['reggae/slow', 'reggae'], 74, '', 8),
}
LEVEL = {'k': 108, 's': 110, 'x': 88, 'h': 80, 'o': 80, 'r': 84, 'p': 50, 'c': 104, 't': 104}   # our usual velocities
BARS = 8                                  # a phrase: 7 bars of the groove and a fill
TICKS = 480                               # per beat
FILL = .4                                 # how different the last bar has to be to count as a fill
AGAIN = 4                                 # so many takes from one recording, from different places (some styles have only one or two recordings)
WORST = 1.45                              # recordings that score less are left out
SAME = .93                                # a take whose groove is this much like one we have is left out


def load(root):
    out = []
    for r in csv.DictReader(open(os.path.join(root, 'info.csv'))):
        if r['beat_type'] != 'beat' or r['time_signature'] != '4-4':
            continue
        m = mido.MidiFile(os.path.join(root, r['midi_filename']))
        t, notes = 0, []
        for e in mido.merge_tracks(m.tracks):
            t += e.time
            if e.type == 'note_on' and e.velocity:
                notes.append((t / m.ticks_per_beat, PADS.get(e.note, e.note), e.velocity))
        out.append(dict(id=r['id'], drummer=r['drummer'], style=r['style'], bpm=int(r['bpm']), notes=[n for n in notes if n[1] in KIND]))
    return out


def bars_of(notes):
    near = [b - round(b) for b, p, v in notes if abs(b - round(b)) < .11 and KIND[p] in 'ksrx']
    lead = st.median(near) if near else 0
    bars = {}
    for b, p, v in notes:
        b -= lead
        i = math.floor((b + .12) / 4)
        bars.setdefault(i, []).append((b - 4 * i, p, v))
    return bars, lead


def shape(bar):
    f = {}
    for b, p, v in bar:
        if KIND[p] != 'c':
            k = (round(b * 4) % 16, KIND[p])
            f[k] = max(f.get(k, 0), v / 127)
    return f


def alike(a, b):
    n = math.sqrt(sum(x * x for x in a.values()) * sum(x * x for x in b.values()))
    return sum(v * b.get(k, 0) for k, v in a.items()) / n if n else 0


def phrases(o, want, most):
    """up to AGAIN sets of phrases, each from other bars of the recording"""
    bars, lead = bars_of(o['notes'])
    F = {i: shape(b) for i, b in bars.items()}
    found, pair = [], {}

    def near(i, j):
        if (i, j) not in pair:
            pair[(i, j)] = alike(F[i], F[j])
        return pair[(i, j)]
    for s in range(0, max(bars) - BARS + 2):
        if any(i not in bars or len(bars[i]) < 3 for i in range(s, s + BARS)):
            continue
        # someone keeps the time (hats, ride or toms) in every bar, and the last bar goes on to its end (no ending of a song)
        if any(sum(k in 'hrot' and v > .08 for (_, k), v in F[i].items()) < 4 for i in range(s, s + BARS - 1)):
            continue
        if sum(b >= 2 and v > 30 for b, _, v in bars[s + BARS - 1]) < 4 or not any(b >= 2.9 and v > 30 for b, _, v in bars[s + BARS - 1]):
            continue
        body = [F[i] for i in range(s, s + BARS - 1)]
        even = st.mean(near(s + i, s + j) for i in range(len(body)) for j in range(i))
        at = lambda f, step, kinds: max(f.get((step, k), 0) for k in kinds)
        # the first bar starts with the kick, and the hats or the ride are on the beats
        if want in ('back', 'four') and at(body[0], 0, 'k') < .15:
            continue
        if want == 'back' and (st.mean(sum(at(f, x, 'hropt') > .08 for x in (0, 4, 8, 12)) for f in body) < 2.8):
            continue
        if want == 'back':
            beat = st.mean(min(at(f, 4, 'sx'), at(f, 12, 'sx')) > .3 and at(f, 0, 'k') > .15 for f in body)
        elif want == 'four':
            beat = st.mean(all(f.get((x, 'k'), 0) > .3 for x in (0, 4, 8, 12)) and min(at(f, 4, 's'), at(f, 12, 's')) > .3 for f in body)
        elif want == 'ride':
            beat = st.mean(sum(at(f, x, 'rh') > .15 for x in (0, 4, 8, 12)) >= 3 for f in body)
            if sum(k == 'k' for f in body for _, k in f) > 2.5 * len(body):      # a jazz kick only comments
                continue
        else:
            beat = 1
        hits = [b for i in range(s, s + BARS - 1) for b in bars[i] if KIND[b[1]] in 'ks' and b[2] > 60]
        off = [(b * 4 - round(b * 4)) / 4 * 60000 / o['bpm'] for b, _, _ in hits]
        loose = st.pstdev(off) if len(off) > 3 else 15
        toms = sum(KIND[b[1]] == 't' for i in range(s, s + BARS - 1) for b in bars[i]) / (BARS - 1)
        last = bars[s + BARS - 1]
        fill = min(1, 1 - alike(F[s + BARS - 1], body[-1]) + .05 * min(6, sum(KIND[b[1]] == 't' for b in last)))
        loud = st.mean(sum((v / 127) ** 2 for _, _, v in bars[i]) for i in range(s, s + BARS - 1))
        if beat < .8 or even < .55 or loose > 26 or loud > most:
            continue
        found.append(dict(start=s, loud=loud, score=1.2 * even + beat - loose / 60 - .1 * toms + .6 * fill, even=even, loose=loose, fill=fill))
    if not found:
        return [], bars, lead
    # a quiet, a middle and a loud phrase that do not share their fill
    sets = []
    while len(sets) < AGAIN and len(found) > 1:
        lo, hi = min(w['loud'] for w in found), max(w['loud'] for w in found)
        chosen = []
        for goal in (0, 1, .5):
            t = lo + goal * (hi - lo)
            best = max((w for w in found if all(abs(w['start'] - c['start']) >= BARS // 2 for c in chosen)),
                       key=lambda w: w['score'] - 1.2 * abs(w['loud'] - t) / max(1e-6, hi - lo), default=None)
            if best:
                chosen.append(best)
        sets.append(sorted(chosen, key=lambda w: w['loud']))
        found = [w for w in found if all(abs(w['start'] - c['start']) >= BARS for c in chosen)]
    return sets, bars, lead


def groove(ph, bars):
    """the average bar of a take, to compare takes"""
    f = {}
    for p in ph:
        for i in range(p['start'], p['start'] + BARS - 1):
            for k, v in shape(bars[i]).items():
                f[k] = f.get(k, 0) + v
    return f


def show(bar):
    rows = {}
    for b, p, v in sorted(bar):
        rows.setdefault(KIND[p], ['.'] * 16)[round(b * 4) % 16] = 'X' if v > 95 else 'x' if v > 50 else '-'
    return ' '.join(f"{c}:{''.join(rows[c])}" for c in 'ksxhporct' if c in rows)


def level(notes, style):
    """brings each drum to our usual level (the pads differ a lot), but keeps the accents"""
    gain = {}
    for c, goal in LEVEL.items():
        v = sorted(n[2] for n in notes if KIND[n[1]] == c and (c != 's' or n[2] > 60))
        if v and not (style == 'jazz' and c in 'ksxt'):
            gain[c] = max(.6, min(1.7, goal / v[int(.6 * (len(v) - 1))]))
    return gain


def main():
    root, verbose = sys.argv[1], '--show' in sys.argv
    data, styles = load(root), {}
    for name, (names, bpm, want, count) in STYLES.items():
        cand = []
        for o in data:
            if o['style'] not in names or not .72 <= o['bpm'] / bpm <= 1.4:
                continue
            sets, bars, lead = phrases(o, want, 7.5 if name == 'ballad' else 99)
            for again, ph in enumerate(sets):
                if len(ph) >= 2 and max(p['fill'] for p in ph) >= FILL:
                    q = st.mean(p['score'] for p in ph) - .8 * abs(math.log(o['bpm'] / bpm)) - .06 * names.index(o['style']) + .1 * (len(ph) == 3)
                    if q >= WORST:
                        cand.append((q - .3 * again, o, ph, bars, lead, again))
        cand.sort(key=lambda c: -c[0])
        takes, have = [], []
        for q, o, ph, bars, lead, again in cand:
            if len(takes) == count:
                break
            mine = groove(ph, bars)
            if any(alike(mine, g) > SAME for g in have):
                continue
            have.append(mine)
            notes = [n for p in ph for i in range(p['start'], p['start'] + BARS) for n in bars[i]]
            gain = level(notes, name)
            odd = [b * 4 - round(b * 4) for b, _, v in notes if round(b * 4) % 2]
            swung = name == 'jazz' or (len(odd) > 8 and st.median(odd) > .12)
            if verbose:
                print(f"\n== {name}: {o['id']}#{again + 1} {o['style']} {o['bpm']} BPM  score {q:.2f}  lead {lead * 60000 / o['bpm']:.0f} ms  swung {swung}")
            out = []
            for p in ph:
                enc = []
                for i in range(p['start'], p['start'] + BARS):
                    bar = {}
                    for b, k, v in sorted(bars[i]):
                        # in beats with a backbeat the app sets the crash on the first beat itself (at the start of a part and after a fill)
                        if want in ('back', 'four') and i == p['start'] and KIND[k] == 'c' and b < .5:
                            continue
                        t = max(0 if i == p['start'] else -57, round(b * TICKS))
                        v = max(1, min(127, round(v * gain.get(KIND[k], 1))))
                        twin = next((x for x in bar if x[1] == k and abs(x[0] - t) < 24), None)
                        if twin:
                            bar[twin] = max(bar[twin], v)
                        else:
                            bar[(t, k)] = v
                    enc.append([x for (t, k), v in sorted(bar.items()) for x in (t, k, v)])
                if verbose:
                    print(f"  phrase at {p['start']}: loud {p['loud']:.1f} even {p['even']:.2f} loose {p['loose']:.0f} ms fill {p['fill']:.2f}")
                    for i in (0, 1, BARS - 1):
                        print('    ', show(bars[p['start'] + i]))
                out.append(dict(fill=p['fill'] >= FILL, bars=enc))
            takes.append(dict(id=o['id'] + (f'#{again + 1}' if again else ''), bpm=o['bpm'], swung=swung, phrases=out))
        styles[name] = takes
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(json.dumps(dict(source='Groove MIDI Dataset v1.0.0, Google LLC, CC BY 4.0 (passages chosen and adapted, see tools/drum-grooves)', ticks=TICKS, styles=styles), separators=(',', ':')) + '\n')
    print({k: len(v) for k, v in styles.items()}, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
