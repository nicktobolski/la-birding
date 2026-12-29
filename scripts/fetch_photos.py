"""Download each species photo once and save 320 and 640 px WebP copies.

One 900 px file per species is fetched from Avicommons and both sizes are made
from it. Species that already have both files are skipped.

A bird with a "replacement" uses a photo picked by hand from iNaturalist, because
the Avicommons one had no usable licence. "crop" is [left, top, width] as fractions
of the original, always cut to 4:3 like the rest.
"""
import io, json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BIRDS = ROOT / "site/data/birds.json"
PHOTOS = ROOT / "site/photos"
WIDTHS = (640, 320)


def fetch(bird):
    stem = f"{bird['ebird_code']}-{bird['photo_key']}"
    paths = {w: PHOTOS / f"{stem}-{w}.webp" for w in WIDTHS}
    if not all(p.exists() for p in paths.values()):
        url = bird["photo_url"].replace("-480.", "-900.")
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "bird-guide-build/1.0"}), timeout=30) as r:
                    img = Image.open(io.BytesIO(r.read())).convert("RGB")
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(2 * (attempt + 1))
        if "replacement" in bird:
            x, y, w = bird["replacement"]["crop"]
            left, top, width = img.width * x, img.height * y, img.width * w
            if top + width * 3 / 4 > img.height + 1:
                raise ValueError("crop runs off the photo")
            img = img.crop(tuple(round(v) for v in (left, top, left + width, top + width * 3 / 4)))
        for w, path in paths.items():
            if img.width < w:
                raise ValueError(f"source is only {img.width}px wide")
            img.resize((w, w * 3 // 4), Image.LANCZOS).save(path, "WEBP", quality=76, method=6)
    with Image.open(paths[640]) as im:
        return {"file": stem, "width": im.width, "height": im.height}


def main():
    PHOTOS.mkdir(parents=True, exist_ok=True)
    birds = json.loads(BIRDS.read_text("utf8"))
    failed = []
    with ThreadPoolExecutor(4) as pool:
        jobs = [(b, pool.submit(fetch, b)) for b in birds]
        for b, job in jobs:
            try:
                b["photo"] = job.result()
            except Exception as e:
                failed.append(f"{b['name']}: {e}")
    BIRDS.write_text(json.dumps(birds, indent=1, ensure_ascii=False) + "\n", "utf8", newline="\n")
    print(f"{len(birds) - len(failed)} of {len(birds)} photos ready")
    if failed:
        sys.exit("\n".join(failed))


if __name__ == "__main__":
    main()
