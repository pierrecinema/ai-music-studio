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

