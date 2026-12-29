"""Trace each photo to its original and record the licence stated there.

Avicommons' licence versions are unreliable ("CC0 2.0" does not exist), so only
the source ID comes from Avicommons. The licence itself is read from the
original on iNaturalist, Wikimedia Commons or Flickr.

Source records are cached in .cache/, so a rerun only asks for what is missing.
"""
import json, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIRDS = ROOT / "site/data/birds.json"
CACHE = ROOT / ".cache/avicommons.json"
CC0 = ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/")


def get(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "bird-guide-credits/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))


def source_record(bird):
    if "replacement" in bird:  # chosen by hand from iNaturalist, see fetch_photos.py
        return {"source": "inat", "id": bird["photo_key"], "observation": bird["replacement"]["observation"],
                "key": bird["photo_key"], "cropped": True, "mirrored": False}
    s = get(f"https://avicommons.org/api/species/{bird['ebird_code']}")["species"]
    time.sleep(0.2)
    crop = (s.get("crop") or {}).get("percent") or {}
    return {
        "source": s["source"], "id": s["sourceId"], "observation": s.get("iNatObsId"), "key": s["sourceKey"],
        "cropped": crop.get("width", 100) < 99.5 or crop.get("height", 100) < 99.5, "mirrored": bool(s.get("flip")),
    }


def chunks(items, n):
    return [items[i:i + n] for i in range(0, len(items), n)]


def cc(url):
    """Name a licence from its creativecommons.org deed URL."""
    url = url.replace("http://", "https://").removesuffix("deed.en").rstrip("/") + "/"
    if "/publicdomain/zero/" in url:
        return CC0
    m = re.fullmatch(r"https://creativecommons\.org/licenses/([a-z-]+)/([\d.]+)/", url)
    return (f"CC {m[1].upper()} {m[2]}", url) if m else None


def from_inaturalist(records):
    """records: name -> source record. iNaturalist uses 4.0 licences, and CC0 1.0."""
    photos = {}
    ids = sorted({r["observation"] for r in records.values() if r["observation"]})
    for group in chunks(ids, 30):
        for obs in get("https://api.inaturalist.org/v1/observations/" + ",".join(group))["results"]:
            for p in obs["photos"]:
                photos[str(p["id"])] = (p["license_code"], obs["id"])
        time.sleep(1)
    for name, r in records.items():
        code, obs = photos.get(r["id"], (None, None))
        lic = CC0 if code == "cc0" else cc(f"https://creativecommons.org/licenses/{code[3:]}/4.0/") if code else None
        yield name, lic, obs and f"https://www.inaturalist.org/observations/{obs}"


def from_commons(records):
    titles = {n: "File:" + urllib.parse.unquote(r["id"].split("/")[-1]).replace("_", " ") for n, r in records.items()}
    pages = {}
    for group in chunks(sorted(set(titles.values())), 40):
        q = urllib.parse.urlencode({"action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo",
                                    "iiprop": "extmetadata|url", "titles": "|".join(group)})
        for p in get("https://commons.wikimedia.org/w/api.php?" + q)["query"]["pages"]:
            pages[p["title"]] = (p.get("imageinfo") or [None])[0]
    for name, title in titles.items():
        info = pages.get(title)
        url = info and info["extmetadata"].get("LicenseUrl", {}).get("value")
        yield name, url and cc(url), info and info["descriptionurl"]


def flickr_short_url(photo_id):
    alphabet = "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"
    n, code = int(photo_id), ""
    while n:
        n, i = divmod(n, 58)
        code = alphabet[i] + code
    return "https://flic.kr/p/" + code


def from_flickr(records):
    for name, r in records.items():
        page = flickr_short_url(r["id"].split("/")[-1].split("_")[0])
        info = get("https://www.flickr.com/services/oembed/?" + urllib.parse.urlencode({"format": "json", "url": page}))
        time.sleep(0.5)
        yield name, cc(info.get("license_url") or ""), info.get("web_page") or page


def main():
    birds = json.loads(BIRDS.read_text("utf8"))
    cache = json.loads(CACHE.read_text("utf8")) if CACHE.exists() else {}
    todo = [b for b in birds if b["photo_key"] not in cache]
    with ThreadPoolExecutor(3) as pool:
        for b, rec in zip(todo, pool.map(source_record, todo)):
            cache[b["photo_key"]] = rec
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps(cache, indent=1), "utf8")

    by_name = {b["name"]: b for b in birds}
    problems = []
    for source, resolve in (("inat", from_inaturalist), ("wikipedia", from_commons), ("flickr", from_flickr)):
        records = {b["name"]: cache[b["photo_key"]] for b in birds if cache[b["photo_key"]]["source"] == source}
        for name, lic, page in resolve(records):
            b, rec = by_name[name], records[name]
            if rec["key"] != b["photo_key"]:
                problems.append(f"{name}: Avicommons has since changed this photo")
            if not lic or not page:
                problems.append(f"{name}: no Creative Commons licence found at the original ({source}: {rec['id']}, {page})")
                continue
            if "-ND" in lic[0]:
                problems.append(f"{name}: {lic[0]} does not allow cropped copies, choose another photo ({page})")
                continue
            b["license"] = {"name": lic[0], "url": lic[1]}
            b["source_url"] = page
            b["changes"] = [c for c in ("cropped", "mirrored") if rec[c]] + ["resized"]
    BIRDS.write_text(json.dumps(birds, indent=1, ensure_ascii=False) + "\n", "utf8", newline="\n")
    print(f"{sum('license' in b for b in birds)} of {len(birds)} resolved")
    if problems:
        sys.exit("\n".join(problems))


if __name__ == "__main__":
    main()
