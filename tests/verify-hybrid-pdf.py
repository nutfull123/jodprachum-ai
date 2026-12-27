"""Independent PDF parser/rasterizer checks for vector ink over RGB underlays."""
import pathlib
import re
import subprocess
import sys
import tempfile
import zlib

pdf = pathlib.Path(sys.argv[1])
info = subprocess.check_output(["pdfinfo", "-f", "1", "-l", "3", str(pdf)], text=True)
assert re.search(r"Pages:\s+3\b", info), info
assert re.search(r"Page\s+1 size:\s+240 x 180 pts", info), info
assert re.search(r"Page\s+2 size:\s+180 x 240 pts", info), info
assert re.search(r"Page\s+3 size:\s+240 x 180 pts", info), info
images = subprocess.check_output(["pdfimages", "-list", str(pdf)], text=True)
rows = [line.split() for line in images.splitlines() if re.match(r"\s*\d+\s+\d+\s+", line)]
assert len(rows) == 2 and [r[0] for r in rows] == ["1", "3"], images
assert all(r[3:5] == ["320", "240"] for r in rows), images
data = pdf.read_bytes()
assert b"/FlateDecode" in data and b"/GS360 gs" in data and b" c\n" in data
assert data.find(b"/Bg Do") < data.find(b"/GS1000 gs") < data.find(b"/GS360 gs")
streams = list(re.finditer(rb"/Subtype /Image [^\n]+/Length (\d+) >>\nstream\n", data))
assert len(streams) == 2
colors = (b"\xff\x00\x00", b"\x00\xff\x00", b"\x00\x00\xff", b"\xff\xff\xff")
rgb = (colors[0] * 160 + colors[1] * 160) * 120 + (colors[2] * 160 + colors[3] * 160) * 120
for stream in streams:
    size = int(stream.group(1))
    assert size < len(rgb) // 10, size
    assert zlib.decompress(data[stream.end():stream.end() + size]) == rgb
with tempfile.TemporaryDirectory() as tmp:
    for dpi in (72, 288):
        for page in (1, 2, 3):
            stem = pathlib.Path(tmp) / f"{dpi}-{page}"
            subprocess.run(["pdftoppm", "-f", str(page), "-l", str(page), "-r", str(dpi), "-singlefile", str(pdf), str(stem)], check=True)
            magic, size, depth, pixels = stem.with_suffix(".ppm").read_bytes().split(b"\n", 3)
            assert magic == b"P6" and depth == b"255"
            w, h = map(int, size.split())
            factor = dpi / 96
            assert (w, h) == ((int(240*factor), int(320*factor)) if page == 2 else (int(320*factor), int(240*factor)))
            assert len(pixels) == w*h*3
            def pixel(x, y):
                i = (int(y*factor)*w+int(x*factor))*3
                return tuple(pixels[i:i+3])
            def check(x, y, expected, tolerance=4):
                actual = pixel(x, y)
                assert all(abs(a-b) <= tolerance for a,b in zip(actual,expected)), (dpi,page,x,y,actual,expected)
            if page != 2:
                check(20,20,(255,0,0)); check(300,20,(0,255,0))
                check(20,220,(0,0,255)); check(300,220,(255,255,255))
            if page == 1:
                check(100,60,(0,0,0))
                check(100,180,(92,92,163),6)
            if page == 2:
                check(10,10,(255,255,255))
print("Poppler: hybrid RGB orientation, lossless colors, alpha and vector ink over image, mixed MediaBoxes at 72/288 DPI passed")
