"""Where in a finished song are its verses and choruses? For songs with a voice of their own for each part.

The music model gets the lyrics but does not say when it sings which line. So a speech recognition (Whisper small by OpenAI, Apache-2.0;
250 MB, downloaded once, about half a minute on the processor) listens to the separated vocals, and what it hears is laid against the lyrics
word by word, in order. It may mishear a lot: for the start of a verse a few right words near it are enough. The change itself is put into
the quietest place between the last word of one part and the first word of the next.
"""
from __future__ import annotations

import json
import os
import re
import unicodedata

import numpy as np

REPO = "https://huggingface.co/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/"
FILES = {
    "onnx/encoder_model_quantized.onnx": "a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92",
    "onnx/decoder_model_merged_quantized.onnx": "ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9",
    "tokenizer.json": "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566",
}
# the languages of Create music
LANGUAGES = {"english": "en", "german": "de", "french": "fr", "spanish": "es", "italian": "it", "portuguese": "pt", "chinese": "zh", "japanese": "ja",
             "korean": "ko", "russian": "ru", "dutch": "nl", "turkish": "tr", "arabic": "ar", "hindi": "hi"}
SR = 16000
ENOUGH = 0.15                                                             # so much of the lyrics must be heard to trust the places
WINDOW = 30                                                               # seconds the model hears at a time

TAG = re.compile(r"^\s*\[([^\]]+)\]\s*$")


def blocks(lyrics: str) -> list[tuple[int | None, dict | None]]:
    """(line of the tag, part or None when it has no words) for every block of the lyrics"""
    out: list[tuple[int | None, dict]] = []
    for n, line in enumerate((lyrics or "").splitlines()):
        m = TAG.match(line)
        if m:
            out.append((n, {"name": m.group(1).strip(), "text": ""}))
        elif line.strip():
            if not out:
                out.append((None, {"name": "", "text": ""}))
            out[-1][1]["text"] += line.strip() + "\n"
    return [(n, p if words_in(p["text"]) else None) for n, p in out]


def parts(lyrics: str) -> list[dict]:
    """The parts of the lyrics in order: [{"name": "Verse 1", "text": "…"}]. Lines before the first tag are a part without a name."""
    return [p for _, p in blocks(lyrics) if p]


def words_in(text: str) -> list[str]:
    """Words as they are compared: small letters without accents; (backing vocals) and [notes] are not sung by the main voice for sure.
    Languages without spaces: every sign is a word"""
    text = re.sub(r"\[[^\]]*\]|\([^)]*\)", " ", text)
    text = "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c)).replace("ß", "ss")
    text = re.sub(r"['’`´]", "", text)
    return re.findall(r"[\u3040-\u30ff\u3400-\u9fff]|[^\W_\u3040-\u30ff\u3400-\u9fff]+", text)


def ensure(stage=lambda text: None) -> str | None:
    """The folder with the speech recognition; None when it cannot be had"""
    from services import beats
    folder = os.path.join(os.path.dirname(beats.model_path()), "whisper-small-q8")
    for name, sha in FILES.items():
        if not beats.fetch(REPO + name, sha, os.path.join(folder, os.path.basename(name)), "the speech recognition", stage):
            return None
    return folder


# ── listening ──

class Ears:
    def __init__(self, folder: str):
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.log_severity_level = 3
        self.enc = ort.InferenceSession(os.path.join(folder, "encoder_model_quantized.onnx"), o, providers=["CPUExecutionProvider"])
        self.dec = ort.InferenceSession(os.path.join(folder, "decoder_model_merged_quantized.onnx"), o, providers=["CPUExecutionProvider"])
        with open(os.path.join(folder, "tokenizer.json"), encoding="utf-8") as f:
            t = json.load(f)
        self.names = {v: k for k, v in t["model"]["vocab"].items()}
        self.special = {a["content"]: a["id"] for a in t["added_tokens"]}
        self.zero = self.special["<|notimestamps|>"] + 1                  # the token for 0.00 s, then every 0.02 s one more
        self.end = self.special["<|endoftext|>"]
        self.past = [i for i in self.dec.get_inputs() if i.name.startswith("past_key_values")]
        self.outs = [o.name for o in self.dec.get_outputs()]
        # the vocabulary writes bytes as printable letters (GPT-2)
        plain = list(range(33, 127)) + list(range(161, 173)) + list(range(174, 256))
        rest = [b for b in range(256) if b not in plain]
        self.byte = {chr(c): b for b, c in zip(plain + rest, plain + [256 + i for i in range(len(rest))])}
        # it must write words: not [Music], (laughter) or notes, its way out when it is not sure
        self.never = [i for i in self.names if i < self.end and re.search(r"[\[\](){}<>♪♫♬♩*#@_|~^=]", self.text([i]))]

    def text(self, tokens: list[int]) -> str:
        return bytes(self.byte[c] for t in tokens for c in self.names.get(t, "") if c in self.byte).decode("utf-8", "replace")

    def _step(self, ids: list[int], hidden: np.ndarray, past: dict | None) -> tuple[np.ndarray, dict]:
        feed = {"input_ids": np.array([ids], dtype=np.int64), "encoder_hidden_states": hidden, "use_cache_branch": np.array([past is not None])}
        for i in self.past:
            feed[i.name] = past[i.name] if past else np.zeros((1, i.shape[1], 0, i.shape[3]), np.float32)
        res = dict(zip(self.outs, self.dec.run(None, feed)))
        now = {k.replace("present", "past_key_values"): v for k, v in res.items() if k.startswith("present")}
        if past:                                                          # what it knows about the sound comes only with the first step
            now.update({k: past[k] for k in now if ".encoder." in k})
        return res["logits"][0, -1], now

    def hear(self, x: np.ndarray, language: str | None) -> list[tuple[float, float, str]]:
        """What is sung in up to 30 s (16 kHz): [(start, end, words)]"""
        import librosa
        x = np.pad(x[:SR * WINDOW], (0, max(0, SR * WINDOW - len(x))))
        mel = librosa.feature.melspectrogram(y=x, sr=SR, n_fft=400, hop_length=160, n_mels=80)[:, :WINDOW * 100]
        db = np.log10(np.maximum(mel, 1e-10))
        db = (np.maximum(db, db.max() - 8) + 4) / 4
        hidden = self.enc.run(None, {"input_features": db[None].astype(np.float32)})[0]
        start = self.special["<|startoftranscript|>"]
        code = f"<|{language}|>"
        if code not in self.special:
            logits, _ = self._step([start], hidden, None)
            langs = [i for k, i in self.special.items() if re.fullmatch(r"<\|[a-z]{2,3}\|>", k)]
            code = next(k for k, i in self.special.items() if i == langs[int(np.argmax(logits[langs]))])
        logits, past = self._step([start, self.special[code], self.special["<|transcribe|>"]], hidden, None)
        seen: list[int] = []
        while len(seen) < 220:
            at = [t for t in seen if t >= self.zero]
            last, before = seen[-1] if seen else -1, seen[-2] if len(seen) > 1 else self.zero
            logits[self.end + 1:self.zero] = -np.inf
            logits[self.never] = -np.inf
            if not seen:
                logits[:self.zero] = -np.inf
                logits[self.zero + 51:] = -np.inf
            elif last >= self.zero:
                if before >= self.zero:
                    logits[self.zero:] = -np.inf                          # a start time: words have to follow
                else:
                    logits[:self.end] = -np.inf                           # an end time: the next start or the end
            if at:
                logits[self.zero:at[-1] + (0 if last >= self.zero and before < self.zero else 1)] = -np.inf
            if seen and last < self.zero or not seen:
                m = float(logits.max())
                p = np.exp(logits - m)
                if p[self.zero:].sum() > p[:self.zero].max():
                    logits[:self.zero] = -np.inf
            t = int(np.argmax(logits))
            if t == self.end:
                break
            seen.append(t)
            if len(seen) > 30 and len(set(seen[-24:])) <= 6:              # it repeats itself
                break
            logits, past = self._step([t], hidden, past)
        out, a, line = [], 0.0, []
        for t in seen:
            if t < self.zero:
                line.append(t)
                continue
            s = (t - self.zero) * 0.02
            if line:
                out.append((a, s, self.text(line).strip()))
                line = []
            a = s
        if line:
            out.append((a, float(WINDOW), self.text(line).strip()))
        return out


def loud(x: np.ndarray, sr: int, step: float = 0.02) -> np.ndarray:
    """How loud the vocals are, every 20 ms"""
    k = int(sr * step)
    m = x if x.ndim == 1 else x.mean(1)
    return np.sqrt((m[:len(m) // k * k].reshape(-1, k) ** 2).mean(1) + 1e-12)


def quiet_place(level: np.ndarray, a: float, b: float, step: float = 0.02) -> float:
    """The middle of the quietest 0.2 s between two times"""
    i, j = max(0, int(a / step)), min(len(level), int(np.ceil(b / step)))
    if j - i < 3:
        return (a + b) / 2
    soft = np.convolve(level, np.ones(9) / 9, "same")[i:j]
    low = np.flatnonzero(soft <= soft.min() * 1.5 + 1e-4)                 # a long pause: its middle
    first = low[np.argmin(soft[low])]
    run = [first, first]
    while run[0] - 1 in low:
        run[0] -= 1
    while run[1] + 1 in low:
        run[1] += 1
    return (i + (run[0] + run[1]) / 2 + 0.5) * step


def listen(x: np.ndarray, sr: int, folder: str, language: str | None, report=lambda f: None, cancelled=lambda: False) -> list[tuple[float, float, str]]:
    """Everything that is sung in the song: [(start, end, words)]; the song is cut into pieces at quiet places"""
    import librosa
    ears = Ears(folder)
    level = loud(x, sr)
    y = librosa.resample((x if x.ndim == 1 else x.mean(1)).astype(np.float32), orig_sr=sr, target_sr=SR)
    y = y / (float(np.abs(y).max()) or 1)
    total, a, out = len(y) / SR, 0.0, []
    while a < total - 0.5:
        if cancelled():
            raise RuntimeError("Cancelled")
        b = total if total - a <= WINDOW - 1 else quiet_place(level, a + WINDOW * 0.6, a + WINDOW - 1)
        out += [(a + s, min(b, a + e), t) for s, e, t in ears.hear(y[int(a * SR):int(b * SR)], language) if a + s < b]
        a = b
        report(min(1.0, a / total))
    return out


# ── laying it against the lyrics ──

def _like(a: str, b: str) -> float:
    if a == b:
        return 1.0
    if min(len(a), len(b)) < 3:
        return 0.0
    from difflib import SequenceMatcher
    r = SequenceMatcher(None, a, b, autojunk=False).ratio()
    return r if r >= 0.65 else 0.0


JUMP = 6.0                  # what it costs to go on at another place of the lyrics: about four right words
SKIP = 0.04                 # … and to leave out one word


def align(want: list[str], got: list[str]) -> list[int | None]:
    """Which word of the lyrics each heard word is; None: none of them. In the order of the lyrics as long as that fits: the music models
    also leave out verses and sing a chorus once more than written, then it goes on at another place (JUMP)."""
    n = len(want)
    known: dict[tuple[str, str], float] = {}
    # short words are everywhere: they count less
    weight = np.array([0.35 if len(w) < 4 and w.isascii() else 1.0 for w in want], np.float32)
    best = np.full(n + 1, -99.0, np.float32)                              # best[i]: the last right word was number i (1 = the first; 0: none yet)
    best[0] = 0
    came = np.zeros((len(got), n + 1), np.int32)                          # from where; -1: this heard word is none of the lyrics
    place = np.arange(n + 1) * SKIP
    for j, b in enumerate(got):
        for a in set(want):
            if (a, b) not in known:
                known[a, b] = _like(a, b)
        sim = np.array([known[a, b] for a in want], np.float32)
        gain = np.where(sim > 0, (2 * sim - 0.6) * weight, -99.0)
        sums = best + place
        top = np.maximum.accumulate(sums)                                 # the best place before, a little worse with every word left out
        where = np.maximum.accumulate(np.where(sums >= top, np.arange(n + 1), 0))
        forward, start = top[:-1] - place[:-1], where[:-1].copy()
        row = best[:-1] + 0.4                                             # two right words in a row
        row[0] = best[0]
        start = np.where(row >= forward, np.arange(n), start)
        forward = np.maximum(row, forward)
        far = int(np.argmax(best))
        start = np.where(best[far] - JUMP > forward, far, start)
        forward = np.maximum(forward, best[far] - JUMP) + gain
        better = forward > best[1:]
        came[j, 0] = -1
        came[j, 1:] = np.where(better, start, -1)
        best = np.concatenate([best[:1], np.where(better, forward, best[1:])])
    out: list[int | None] = [None] * len(got)
    i = int(np.argmax(best))
    for j in range(len(got) - 1, -1, -1):
        if i and came[j, i] >= 0:
            out[j] = i - 1
            i = int(came[j, i])
    return out


def find(lyrics: str, heard: list[tuple[float, float, str]], level: np.ndarray, total: float) -> tuple[list[dict], float]:
    """([{"part": number, "name", "start", "end"}] one after the other without gaps, from the start of the song to its end; how much of
    the lyrics was heard: 0 to 1). A part can be missing, and one can come twice, when it was sung like that."""
    song = parts(lyrics)
    want = [(w, k) for k, p in enumerate(song) for w in words_in(p["text"])]
    got: list[tuple[str, float, float]] = []
    for a, b, text in heard:
        ws = words_in(text)
        at = np.concatenate([[0], np.cumsum([len(w) + 1 for w in ws])]) / max(1, sum(len(w) + 1 for w in ws))
        got += [(w, a + (b - a) * at[i], a + (b - a) * at[i + 1]) for i, w in enumerate(ws)]
    if not want or not got:
        return [], 0.0
    right = [(i, got[j][1], got[j][2]) for j, i in enumerate(align([w for w, _ in want], [g[0] for g in got])) if i is not None]
    if not right:
        return [], 0.0
    part = [k for _, k in want]
    first = [part.index(k) for k in range(len(song))]
    last = [len(part) - 1 - part[::-1].index(k) for k in range(len(song))]
    # how long a word takes in this song: to tell a part nobody understood from one that was not sung
    each = float(np.median([b[1] - a[1] for a, b in zip(right, right[1:]) if b[0] == a[0] + 1] or [0.4]))

    def between(i: int, j: int, a: float, b: float) -> list[tuple[int, float]]:
        """the parts that begin between two right words (i before, j after) and when"""
        k, m = part[i] if i >= 0 else -1, part[j] if j < len(part) else len(song)
        missed = [x for x in range(k + 1, m) if x not in {part[w] for w, _, t in right if t <= a}]       # not one that was sung already
        words_ = j - i - 1
        if missed and (b - a) < 0.5 * each * words_:                      # no time for them: they are not in the song
            missed = []
        starts = [first[x] for x in missed] + ([first[m]] if m < len(song) else [])
        tail = (last[k] - i) if k >= 0 else 0
        if not missed:                                                    # only the end of the one and the start of the other
            starts, lost = [tail] if m < len(song) else [], tail + (j - first[m] if m < len(song) else 0)
        else:
            starts, lost = [x - i - 1 for x in starts], words_
        out = []
        for x, at in zip(missed + ([m] if m < len(song) else []), starts):
            lo, hi = a, b
            if b - a > 1.5 and lost:
                mid = a + (b - a) * at / lost
                lo, hi = max(a, mid - 1.5), min(b, mid + 1.5)
            out.append((x, quiet_place(level, lo - 0.15, max(hi + 0.15, lo + 0.2))))
        return out

    places = [(0, 0.0)] if part[right[0][0]] == 0 else [(x, 0.0 if n == 0 else t) for n, (x, t) in enumerate(between(-1, right[0][0], 0.0, right[0][1]))]
    for (i, _, a), (j, b, _) in zip(right, right[1:]):
        if part[i] != part[j]:
            places += between(i, j, a, b)
    if part[right[-1][0]] < len(song) - 1:
        places += between(right[-1][0], len(part), right[-1][2], total)
    times = np.maximum.accumulate([t for _, t in places]).tolist() + [total]
    out: list[dict] = []
    for n, (k, _) in enumerate(places):
        if len(out) > 1 and out[-2]["part"] == k and out[-1]["end"] - out[-1]["start"] < 5:      # a few words of another part in the middle: misheard
            out.pop()
        if out and out[-1]["part"] == k:
            out[-1]["end"] = round(times[n + 1], 2)
        else:
            out.append({"part": k, "name": song[k]["name"], "start": round(times[n], 2), "end": round(times[n + 1], 2)})
    usual = float(np.percentile(level, 90))
    for p in out:                                                         # is anything sung there at all?
        here = level[int(p["start"] / 0.02):int(p["end"] / 0.02) + 1]
        p["sung"] = bool(len(here) and float(np.mean(here > 0.15 * usual)) > 0.1)
    return out, round(len({i for i, _, _ in right}) / len(want), 2)
