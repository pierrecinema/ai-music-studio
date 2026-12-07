from services import acecpp


def test_cover_params_close_uses_nofsq_in_documented_range():
    assert acecpp.cover_params(1.0) == ("cover-nofsq", 0.5)
    assert acecpp.cover_params(0.6) == ("cover-nofsq", 0.2)
    t, s = acecpp.cover_params(0.8)
    assert t == "cover-nofsq" and 0.2 <= s <= 0.5


def test_cover_params_free_uses_cover_and_grows_with_closeness():
    assert acecpp.cover_params(0.1)[0] == "cover"
    assert acecpp.cover_params(0.1)[1] < acecpp.cover_params(0.5)[1] <= 0.64


def test_multipart_has_every_part_and_the_audio_bytes():
    body, ctype = acecpp.encode_multipart([("request", "request.json", b"{}", "application/json"),
                                           ("audio", "a.wav", b"RIFFdata", "application/octet-stream")])
    boundary = ctype.split("boundary=")[1].encode()
    assert body.count(b"--" + boundary) == 3          # two parts and the closing line
    assert b'name="request"' in body and b'name="audio"' in body and b"RIFFdata" in body
    assert body.endswith(b"--" + boundary + b"--\r\n")


def test_remix_limits_the_song_length_by_the_card():
    from services.acecpp import remix_cap_seconds
    assert remix_cap_seconds(4) == 90                     # small cards: shorter songs, slower
    assert remix_cap_seconds(7) == 120
    assert remix_cap_seconds(8) == 150
    assert remix_cap_seconds(24) == 600
    assert remix_cap_seconds(0) == 600                    # unknown memory: the engine's own error is shown if it fails


def test_long_source_is_cut_into_parts_that_fit():
    from services.acecpp import remix_parts, split_lyrics
    assert remix_parts(449, 90) == 6                      # a 7.5 minute song on a 4 GB card
    assert remix_parts(80, 90) == 1
    assert remix_parts(449, 600) == 1
    parts = split_lyrics("[Verse]\na\n\n[Chorus]\nb\n\n[Bridge]\nc\n\n[Outro]\nd", 2)
    assert len(parts) == 2 and "[Verse]" in parts[0] and "[Outro]" in parts[1]


def test_parts_are_joined_with_a_crossfade():
    import io
    import wave
    import numpy as np
    from services.acecpp import join_wavs

    def wav(n):
        b = io.BytesIO()
        with wave.open(b, "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(1000)
            w.writeframes((np.ones((n, 2)) * 1000).astype("<i2").tobytes())
        return b.getvalue()

    out = join_wavs([wav(5000), wav(5000)], 1.0)
    with wave.open(io.BytesIO(out)) as w:
        assert w.getnframes() == 9000                      # 5000 + 5000 - the 1000 shared frames
