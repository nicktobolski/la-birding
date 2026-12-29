"""Trace each photo to its original and record the licence the photographer chose.

Avicommons' licence versions are unreliable ("CC0 2.0" does not exist), so the
licence is read from iNaturalist, where most photos were first published.
Photos from elsewhere are listed in scripts/other_sources.json, traced by hand.

Answers are cached in .cache/, so an interrupted run picks up where it stopped.
"""
import json, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIRDS = ROOT / "site/data/birds.json"
CACHE = ROOT / ".cache/inaturalist.json"
OTHER = ROOT / "scripts/other_sources.json"
API = "https://api.inaturalist.org/v1/"
PAUSE = 1.0  # iNaturalist asks for about one request a second

# iNaturalist publishes under version 4.0 licences, and CC0 1.0.
LICENSES = {"cc0": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/")}
for kind in ("by", "by-nc", "by-sa", "by-nc-sa"):
    LICENSES[f"cc-{kind}"] = (f"CC {kind.upper()} 4.0", f"https://creativecommons.org/licenses/{kind}/4.0/")


def get(path, **params):
    url = API + path + "?" + urllib.parse.urlencode(params)
    for attempt in range(4):
        time.sleep(PAUSE * (attempt * 5 + 1))
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "bird-guide-credits/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except (urllib.error.URLError, TimeoutError) as e:
            if isinstance(e, urllib.error.HTTPError) and e.code not in (429, 500, 502, 503, 504):
                raise
    raise RuntimeError(f"gave up on {url}")


def users(name, cache={}):
    if name not in cache:
        found = get("users/autocomplete", q=name, per_page=30)["results"]
        cache[name] = [u["id"] for u in found
                       if name.lower() in ((u.get("name") or "").lower(), (u.get("login") or "").lower())]
    return cache[name]


def find(bird):
    ids = users(bird["photographer"])
    if not ids:
        return None
    for page in range(1, 6):
        res = get("observations", user_id=",".join(map(str, ids)), taxon_name=bird["name"],
                  photos="true", per_page=200, page=page)
        for obs in res["results"]:
            for p in obs.get("photos", []):
                if str(p["id"]) == bird["photo_key"]:
                    return {"license": p["license_code"], "observation": obs["id"], "attribution": p["attribution"]}
        if page * 200 >= res["total_results"]:
            return None
    return None


def main():
    birds = json.loads(BIRDS.read_text("utf8"))
    cache = json.loads(CACHE.read_text("utf8")) if CACHE.exists() else {}
    other = json.loads(OTHER.read_text("utf8")) if OTHER.exists() else {}
    CACHE.parent.mkdir(exist_ok=True)
    failed = []
    for b in birds:
        name = b["name"]
        if name in other:
            b["license"], b["source_url"] = other[name]["license"], other[name]["source_url"]
            continue
        if not re.fullmatch(r"\d+", b["photo_key"]):
            failed.append(f"{name}: not from iNaturalist, add it to other_sources.json")
            continue
        if not cache.get(b["photo_key"]):
            cache[b["photo_key"]] = find(b)
            CACHE.write_text(json.dumps(cache, indent=1), "utf8")
        hit = cache[b["photo_key"]]
        if not hit:
            failed.append(f"{name}: photo {b['photo_key']} by {b['photographer']} not found")
        elif hit["license"] not in LICENSES:
            failed.append(f"{name}: original now has licence {hit['license']!r}, Avicommons says {b.get('license_raw')}")
        else:
            label, url = LICENSES[hit["license"]]
            stated = re.sub(r"[ -][\d.]+$", "", b["license_raw"].lower()).replace(" ", "-")
            if stated != hit["license"]:
                failed.append(f"{name}: Avicommons says {b['license_raw']}, original says {hit['license']}")
            b["license"] = {"name": label, "url": url}
            b["source_url"] = f"https://www.inaturalist.org/observations/{hit['observation']}"
    BIRDS.write_text(json.dumps(birds, indent=1, ensure_ascii=False) + "\n", "utf8")
    print(f"{sum('license' in b for b in birds)} of {len(birds)} resolved")
    if failed:
        sys.exit("\n".join(failed))


if __name__ == "__main__":
    main()
