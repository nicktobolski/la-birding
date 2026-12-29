// Fails the build when events and bird data don't line up.
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../site/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const events = read('data/events.json');
const birds = read('data/birds.json');
const problems = [];

const byName = new Map(birds.map(b => [b.name, b]));
if (byName.size !== birds.length) problems.push('birds.json has duplicate names');
const photosBuilt = birds.some(b => b.photo);

for (const e of events) {
  for (const key of ['name', 'when', 'drive', 'about', 'tip']) if (!e[key]) problems.push(`${e.name}: missing ${key}`);
  for (const [a, b] of [...e.seasons, ...e.best]) {
    if (!(a >= 0 && a < b && b <= 12)) problems.push(`${e.name}: bad window [${a}, ${b}]`);
  }
  if (!e.places?.length || e.places.some(p => !p.label || !(p.query || p.zoom))) problems.push(`${e.name}: needs a place with a query or zoom`);
  const { label, lat, lon, radiusKm } = e.area ?? {};
  if (!label || !(lat > 32.4 && lat < 42.1 && lon > -124.6 && lon < -114) || !(radiusKm > 0)) problems.push(`${e.name}: area is missing or outside California`);
  if (!(e.driveMinutes > 0)) problems.push(`${e.name}: needs driveMinutes`);
  if (!e.best.length) problems.push(`${e.name}: no best window`);
  for (const g of e.groups) for (const s of g.species) {
    if (!byName.has(s)) problems.push(`${e.name}: "${s}" is not in birds.json`);
  }
}
for (const b of birds) {
  if (!b.guide_url?.startsWith('https://www.allaboutbirds.org/guide/')) problems.push(`${b.name}: bad guide URL`);
  if (!/^[a-z0-9]+$/.test(b.ebird_code ?? '')) problems.push(`${b.name}: no eBird code, needed for Merlin links`);
  if (!b.photographer) problems.push(`${b.name}: no photographer`);
  if (!photosBuilt) continue;
  if (!b.photo?.width || !b.photo?.height) problems.push(`${b.name}: no photo size`);
  for (const w of [320, 640]) {
    if (!existsSync(new URL(`photos/${b.photo?.file}-${w}.webp`, root))) problems.push(`${b.name}: missing ${w}px photo`);
  }
  if (!b.license?.name || !b.license?.url?.startsWith('https://creativecommons.org/')) problems.push(`${b.name}: no licence`);
  if (/-ND/.test(b.license?.name)) problems.push(`${b.name}: licence does not allow cropped copies`);
  if (!b.source_url) problems.push(`${b.name}: no link to the original photo`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`OK: ${events.length} events, ${birds.length} species${photosBuilt ? ', photos and licences complete' : ''}`);
