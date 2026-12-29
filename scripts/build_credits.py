"""Write site/credits.html from birds.json."""
import json
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
birds = json.loads((ROOT / "site/data/birds.json").read_text("utf8"))


def item(b):
    changes = ", ".join(b["changes"])
    return (f'<li><strong>{escape(b["name"])}</strong> {escape(b["photographer"])}. '
            f'<a href="{escape(b["source_url"])}">Original photo<span class="sr"> of {escape(b["name"])}</span></a>, '
            f'<a href="{escape(b["license"]["url"])}">{escape(b["license"]["name"])}</a>, {changes}.</li>')


items = "\n".join(item(b) for b in sorted(birds, key=lambda b: b["name"]))
page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Photo credits | LA birding year</title>
<meta name="description" content="Photographers, licences and original photos for the LA birding year guide.">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;500;700;800&display=swap">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<main class="w credits">
<p><a href="/">Back to the birding year</a></p>
<h1>Photo credits</h1>
<p>Every bird photo here was shared by its photographer under a Creative Commons license. Most were found through <a href="https://avicommons.org">Avicommons</a>, a library of hand-picked bird photos.</p>
<p>Each entry says how the photo was changed from the original. Photos under a ShareAlike (SA) license stay under that same license in the versions used here. Many photos are for non-commercial use only (NC), so this site carries no ads and sells nothing.</p>
<ul>
{items}
</ul>
</main>
</body>
</html>
"""
(ROOT / "site/credits.html").write_text(page, "utf8", newline="\n")
print(f"credits for {len(birds)} photos")
