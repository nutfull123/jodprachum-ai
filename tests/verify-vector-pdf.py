"""Independent Poppler checks for a generated native vector PDF."""
import pathlib
import re
import subprocess
import sys
import tempfile

pdf = pathlib.Path(sys.argv[1])
info = subprocess.check_output(["pdfinfo", "-f", "1", "-l", "2", str(pdf)], text=True)
assert re.search(r"Pages:\s+2\b", info), info
assert re.search(r"Page\s+1 size:\s+300 x 225 pts", info), info
assert re.search(r"Page\s+2 size:\s+225 x 300 pts", info), info
images = subprocess.check_output(["pdfimages", "-list", str(pdf)], text=True)
assert not any(re.match(r"\s*\d+\s+\d+\s+", line) for line in images.splitlines()), images
data = pdf.read_bytes()
assert b"/ca 0.360" in data and b"/Subtype /Image" not in data
assert b" c\n" in data and b" l S\n" in data

def read_ppm(path):
    magic, size, depth, pixels = path.read_bytes().split(b"\n", 3)
    assert magic == b"P6" and depth == b"255"
    width, height = map(int, size.split())
    assert len(pixels) == width * height * 3
    return width, height, pixels

with tempfile.TemporaryDirectory() as tmp:
    for dpi in (72, 288):
        stem = pathlib.Path(tmp) / f"page-{dpi}"
        subprocess.run(["pdftoppm", "-f", "1", "-l", "1", "-r", str(dpi), "-singlefile", str(pdf), str(stem)], check=True)
        w, h, pixels = read_ppm(stem.with_suffix(".ppm"))
        factor = dpi // 72
        assert (w, h) == (300 * factor, 225 * factor)
        def pixel(x, y):
            i = (int(y * factor) * w + int(x * factor)) * 3
            return tuple(pixels[i:i+3])
        assert max(pixel(150, 75)) < 20, (dpi, pixel(150, 75))
        r, g, b = pixel(150, 127.5)
        assert r > 240 and g > 240 and 145 < b < 185, (dpi, (r, g, b))
        assert min(pixel(250, 15)) > 245
        # The left paper margin is vector red, not part of the ink.
        r, g, b = pixel(63, 15)
        assert r > g + 20 and r > b + 20, (dpi, (r, g, b))
print("Poppler: two MediaBoxes, zero raster images, opaque ink, transparent highlighter and vector paper at 72/288 DPI passed")
