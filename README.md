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
- `site/data/birds.json`: one entry per species. Every species named in an event needs one.

Species lists are what you could plausibly see, not a guarantee. Corrections are welcome as issues.
