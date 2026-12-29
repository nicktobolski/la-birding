# LA birding year

A month-by-month birding guide to Los Angeles for beginners: what's around, where to go and when.

**https://birding.quixottica.com** (link to a month with `?month=july`)

## Run it

    npm install
    npm run dev        # http://localhost:4173
    npm run validate   # events and bird data line up
    npm test           # first time: npx playwright install

Plain HTML, CSS and JavaScript in `site/`, with no build step. Vercel runs the validator and serves the folder. Pushing to `main` deploys.

## Edit it

- `site/data/events.json`: events and their species. `seasons` and `best` are `[start, end]` in months, where 0 is January 1 and 12 is December 31. `until` and `whenAfter` replace the date text once a dated event has passed.
- In `events.json`, `drive` is the drive time shown, from downtown Los Angeles without heavy traffic. `driveMinutes` is the same as a number, used to put nearer events first and for the distance filter.
- `places` are the Google Maps links: `query` is a search, or use `zoom` to show the whole area. `area` is the circle on the California map.
- `site/data/birds.json`: one entry per species. Every species named in an event needs one.

## Photos

Most photos come from [Avicommons](https://avicommons.org). To add a species, add its entry to `birds.json`, then run:

    pip install pillow
    python scripts/fetch_photos.py       # download and resize
    python scripts/resolve_licenses.py   # read each licence from the original photo
    python scripts/build_credits.py      # rewrite the credits page

Each photo keeps its own Creative Commons license, listed on the [credits page](https://birding.quixottica.com/credits). Many are non-commercial, so the site must stay free of ads and sales. Photos marked NoDerivatives can't be used, because these copies are cropped.

## Bird links

On phones, birds open in the Merlin app through `merlinbirds.org/species/<eBird code>`. Without the app, Android falls back to All About Birds and iPhone shows Merlin's web page. Computers use All About Birds. See `site/guide-link.js`.

Species lists are what you could plausibly see, not a guarantee. Corrections are welcome as issues.
