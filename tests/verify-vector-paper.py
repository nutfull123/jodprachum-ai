"""Render all nine native paper styles and sample their vector colors."""
import pathlib
import re
import subprocess
import sys
import tempfile

pdf = pathlib.Path(sys.argv[1])
info = subprocess.check_output(["pdfinfo", str(pdf)], text=True)
assert re.search(r"Pages:\s+9\b", info), info
assert not any(re.match(r"\s*\d+\s+\d+\s+", line) for line in
               subprocess.check_output(["pdfimages", "-list", str(pdf)], text=True).splitlines())
white = (255, 255, 255)
dark = (24, 27, 32)
cases = [
    [((10, 10), white), ((84, 10), white)],
    [((10, 10), white), ((84, 10), (252, 165, 165)), ((10, 36), (226, 232, 240))],
    [((10, 10), white), ((28, 10), (229, 231, 235))],
    [((10, 10), white), ((24, 24), (203, 213, 225))],
    [((10, 10), (253, 248, 236)), ((10, 36), (237, 226, 200)), ((84, 10), (253, 248, 236))],
    [((10, 10), white), ((239, 10), (252, 165, 165)), ((84, 10), white)],
    [((10, 10), dark), ((84, 10), (127, 29, 29)), ((10, 36), (42, 48, 59))],
    [((10, 10), dark), ((28, 10), (42, 48, 59))],
    [((10, 10), dark), ((24, 24), (59, 66, 82))],
]
with tempfile.TemporaryDirectory() as tmp:
    for page, checks in enumerate(cases, 1):
        stem = pathlib.Path(tmp) / f"paper-{page}"
        subprocess.run(["pdftoppm", "-f", str(page), "-l", str(page), "-r", "288", "-singlefile", str(pdf), str(stem)], check=True)
        magic, size, depth, pixels = stem.with_suffix(".ppm").read_bytes().split(b"\n", 3)
        assert (magic, depth) == (b"P6", b"255")
        w, h = map(int, size.split())
        assert (w, h) == (960, 720)
        assert len(pixels) == w * h * 3
        for (x, y), expected in checks:
            i = (y * 3 * w + x * 3) * 3
            actual = tuple(pixels[i:i+3])
            assert all(abs(a-b)<=3 for a,b in zip(actual,expected)), (page,x,y,actual,expected)
print("Poppler: nine vector paper styles, 22 color/position checks, zero raster images passed")
