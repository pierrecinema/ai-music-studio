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


def test_the_memory_of_a_remix():
    from services.acecpp import remix_needs_mb
    for xl, secs, measured in ((0, 240, 581), (0, 600, 1512), (1, 185, 626), (1, 240, 855), (1, 420, 1426), (1, 600, 2249)):
        got = remix_needs_mb(bool(xl), secs, 0)
        assert 0.97 * measured < got < 1.15 * measured, (xl, secs, got)
    four_gb = 4096 - 600
    assert remix_needs_mb(False, 600, 1379) < four_gb                           # ten minutes with Turbo on a 4 GB card
    assert remix_needs_mb(True, 300, 2851) < four_gb < remix_needs_mb(True, 360, 2851)       # XL: five minutes


