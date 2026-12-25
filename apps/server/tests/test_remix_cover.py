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
    for xl, no_fa, secs, measured in ((0, 0, 240, 579), (0, 0, 600, 1512), (1, 0, 240, 855), (1, 0, 600, 2200),
                                      (0, 1, 240, 959), (0, 1, 600, 4491), (1, 1, 600, 8364)):
        got = remix_needs_mb(bool(xl), secs, bool(no_fa), 0)
        assert 0.97 * measured < got < 1.15 * measured, (xl, no_fa, secs, got)
    assert remix_needs_mb(False, 600, False, 1379) < 4096 - 600                 # ten minutes with Turbo on a 4 GB card
    assert remix_needs_mb(True, 240, False, 2851) > 4096 - 600                  # XL: too big there


