import { MONTHS, monthFromUrl, urlForMonth, isPast } from './month.js';
import { californiaMap, miniMap } from './map.js';
import { animateAccordion } from './accordion.js';
import { deviceKind, guideLink } from './guide-link.js';

// Drive times are from downtown Los Angeles.
const LONG_DRIVE = 75; // minutes
const DISTANCES = ['Any distance', 'About an hour or less', 'Longer drives'];
const $ = id => document.getElementById(id);
const load = async path => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};

const today = new Date();
const thisMonth = today.getMonth();
let month = thisMonth;
let distance = 0;
let events = [];
let rows = [];
let setOpen = []; // one function per row
let guide = new Map();

// Seasons and best windows are [start, end] in months: 0 is January 1, 12 is December 31.
const covers = (windows, k) => windows.some(([a, b]) => a < k + 1 && b > k);
const inSeason = (e, k) => covers([...e.seasons, ...e.best], k);
const atBest = (e, k) => covers(e.best, k);

const bars = (windows, cls) => windows
  .map(([a, b]) => `<i class="${cls}" style="left:${a / 12 * 100}%;width:${(b - a) / 12 * 100}%"></i>`)
  .join('');

const escape = text => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

// On phones, claim a small size so the 320 px file is used: sharp enough, and a third of the data.
const SIZES = '(max-width: 479px) 100px, 210px';

const device = deviceKind(navigator);

const tile = ({ name, photographer, photo, ...bird }) => `<li title="Photo: ${escape(photographer)}"><a href="${guideLink(bird, device)}">`
  + `<img src="/photos/${photo.file}-320.webp" srcset="/photos/${photo.file}-320.webp 320w, /photos/${photo.file}-640.webp 640w"`
  + ` sizes="${SIZES}" width="${photo.width}" height="${photo.height}" alt="" loading="lazy" decoding="async">`
  + `<span>${name}</span></a></li>`;

const photoGrid = group => `<h3>${group.title}</h3><ul class="birds">${group.species
  .map(name => tile(guide.get(name))).join('')}</ul>`;

// Photos are added the first time an event is opened.
function fillGrids(row) {
  const slot = row.querySelector('.grids');
  if (!slot.hasChildNodes()) slot.innerHTML = events[rows.indexOf(row)].groups.map(photoGrid).join('')
    + '<p class="credit"><a href="/credits">Photo credits</a></p>';
}

// A place with a "query" is searched by name. One with a "zoom" shows the whole area.
const mapsUrl = ({ query, zoom }, { lat, lon }) => 'https://www.google.com/maps/' + (query
  ? `search/?api=1&query=${encodeURIComponent(query)}`
  : `@?api=1&map_action=map&center=${lat}%2C${lon}&zoom=${zoom}`);

const whereLine = e => `<p>Google Maps: ${e.places
  .map(p => `<a href="${escape(mapsUrl(p, e.area))}">${p.label}</a>`).join('; ')}</p>`;

const eventRow = e => {
  const when = e.until && isPast(e.until, today) ? e.whenAfter : e.when;
  const sources = e.sources.map(s => `<a href="${s.url}">${s.label}</a>`).join('; ');
  return `<details><summary class="row">${miniMap(e.area)}<span class="name">${e.name}<small>${when} · ${e.drive}</small></span>`
    + `<span class="track" aria-hidden="true">${bars(e.seasons, '')}${bars(e.best, 'p')}</span></summary>`
    + `<div class="panel"><div class="body">${californiaMap(e.area)}<div class="intro"><p>${e.about}</p><p>${e.tip}</p>${whereLine(e)}</div><div class="grids"></div>`
    + `${sources ? `<p class="source">Source: ${sources}</p>` : ''}</div></div></details>`;
};

function drawControls() {
  $('months').innerHTML = MONTHS.map((name, i) => `<label class="${i === thisMonth ? 'now-m' : ''}">`
    + `<input class="sr" type="radio" name="m" id="m${i}" value="${i}" aria-label="${name}${i === thisMonth ? ', this month' : ''}">`
    + `<i class="s" aria-hidden="true">${name[0]}</i><i class="l" aria-hidden="true">${name.slice(0, 3)}</i></label>`).join('');
  $('chips').innerHTML = DISTANCES.map((name, i) =>
    `<label><input class="sr" type="radio" name="f" id="f${i}" value="${i}">${name}</label>`).join('');
  $('flock').innerHTML = [[0, 0], [1, -1], [1, 1], [2, -2], [2, 2], [3, -3], [3, 3], [4, -4]].map(([x, y]) =>
    `<use href="#g" transform="translate(${640 - x * 44 + (y > 0 ? 4 : 0)} ${88 + y * 15}) scale(${1 - x * .05})"/>`).join('');
}

function draw() {
  $('m' + month).checked = $('f' + distance).checked = true;
  $('list').style.setProperty('--m', month);

  const shown = events.map(e => !distance || (e.driveMinutes > LONG_DRIVE) === (distance === 2));
  const on = events.filter((e, i) => shown[i] && inSeason(e, month));
  const best = on.filter(e => atBest(e, month));

  rows.forEach((row, i) => {
    row.hidden = !shown[i];
    row.classList.toggle('on', inSeason(events[i], month));
  });
  // In season first. Events are already in order of distance, and sorting keeps that order.
  const rank = e => inSeason(e, month) ? 0 : 1;
  $('list').append(...rows.map((row, i) => [row, rank(events[i])]).sort((a, b) => a[1] - b[1]).map(x => x[0]));

  $('h').textContent = `${MONTHS[month]}${month === thisMonth ? ', this month' : ''}: ${on.length || 'no'} ${on.length === 1 ? 'event' : 'events'} in season`;
  $('s').textContent = best.length ? `At their best: ${best.map(e => e.name).join('; ')}.`
    : on.length ? 'Nothing at its peak at this distance.' : 'Try a different distance or month.';
}

// Each month starts with only its nearest event at its best open.
function resetOpen() {
  const first = events.findIndex((e, i) => !rows[i].hidden && atBest(e, month));
  setOpen.forEach((set, i) => set(i === first));
}

function changeMonth(index) {
  month = index;
  draw();
  resetOpen();
  // From deep inside a long event, go back up to the new month's heading.
  const bar = document.querySelector('.pick').offsetHeight;
  const top = document.querySelector('.now').getBoundingClientRect().top;
  if (top < bar) scrollBy({ top: top - bar, behavior: 'instant' });
}

// Read the month from the address. Old #july links are rewritten to ?month=july.
function readUrl() {
  const { index, legacy } = monthFromUrl(location);
  if (legacy) history.replaceState(null, '', urlForMonth(location, index));
  return index;
}

function retireDatedLinks() {
  for (const a of document.querySelectorAll('a[data-until]')) {
    if (!isPast(a.dataset.until, today)) continue;
    a.href = a.dataset.afterHref;
    a.textContent = a.dataset.afterText;
  }
}

document.addEventListener('change', ({ target }) => {
  if (target.name === 'm') {
    const index = Number(target.value);
    history.replaceState(null, '', urlForMonth(location, index));
    changeMonth(index);
  } else if (target.name === 'f') {
    distance = Number(target.value);
    draw();
  }
});

// A photo that fails to load leaves the name on the tile's solid color.
document.addEventListener('error', ({ target }) => {
  if (target.tagName === 'IMG') target.hidden = true;
}, true);

addEventListener('hashchange', () => {
  const index = readUrl();
  if (index >= 0 && index !== month) changeMonth(index);
});

async function start() {
  const fromUrl = readUrl();
  if (fromUrl >= 0) month = fromUrl;
  drawControls();
  retireDatedLinks();
  try {
    const [eventData, birds] = await Promise.all([load('/data/events.json'), load('/data/birds.json')]);
    events = eventData.sort((a, b) => a.driveMinutes - b.driveMinutes);
    guide = new Map(birds.map(b => [b.name, b]));
    $('list').innerHTML = events.map(e => eventRow(e)).join('');
  } catch (err) {
    console.error(err);
    $('h').textContent = 'The events could not be loaded';
    $('s').textContent = 'Check your connection and reload the page.';
    return;
  }
  rows = [...$('list').children];
  setOpen = rows.map(row => animateAccordion(row, fillGrids));
  for (const row of rows) row.addEventListener('toggle', () => row.open && fillGrids(row));
  draw();
  resetOpen();
}
start();
