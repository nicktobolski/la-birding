import { MONTHS, monthFromUrl, urlForMonth, isPast } from './month.js';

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

// Seasons and best windows are [start, end] in months: 0 is January 1, 12 is December 31.
const covers = (windows, k) => windows.some(([a, b]) => a < k + 1 && b > k);
const inSeason = (e, k) => covers([...e.seasons, ...e.best], k);
const atBest = (e, k) => covers(e.best, k);

const bars = (windows, cls) => windows
  .map(([a, b]) => `<i class="${cls}" style="left:${a / 12 * 100}%;width:${(b - a) / 12 * 100}%"></i>`)
  .join('');

const speciesList = (group, guide) => `<h3>${group.title}</h3><ul>${group.species
  .map(name => `<li><a href="${guide.get(name).guide_url}">${name}</a></li>`)
  .join('')}</ul>`;

const eventRow = (e, guide) => {
  const when = e.until && isPast(e.until, today) ? e.whenAfter : e.when;
  const sources = e.sources.map(s => `<a href="${s.url}">${s.label}</a>`).join('; ');
  return `<details><summary class="row"><span class="name">${e.name}<small>${when} · ${e.drive}</small></span>`
    + `<span class="track" aria-hidden="true">${bars(e.seasons, '')}${bars(e.best, 'p')}</span></summary>`
    + `<div class="body"><p>${e.about}</p><p>${e.tip}</p>${e.groups.map(g => speciesList(g, guide)).join('')}`
    + `${sources ? `<p>Source: ${sources}</p>` : ''}</div></details>`;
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

  const shown = events.map(e => !distance || Number(e.longDrive) === distance - 1);
  const on = events.filter((e, i) => shown[i] && inSeason(e, month));
  const best = on.filter(e => atBest(e, month));

  rows.forEach((row, i) => {
    row.hidden = !shown[i];
    row.classList.toggle('on', inSeason(events[i], month));
  });
  const rank = e => atBest(e, month) ? 0 : inSeason(e, month) ? 1 : 2;
  $('list').append(...rows.map((row, i) => [row, rank(events[i])]).sort((a, b) => a[1] - b[1]).map(x => x[0]));

  $('h').textContent = `${MONTHS[month]}${month === thisMonth ? ', this month' : ''}: ${on.length || 'no'} ${on.length === 1 ? 'event' : 'events'} in season`;
  $('s').textContent = best.length ? `At their best: ${best.map(e => e.name).join('; ')}.`
    : on.length ? 'Nothing at its peak at this distance.' : 'Try a different distance or month.';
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
    month = Number(target.value);
    history.replaceState(null, '', urlForMonth(location, month));
  } else if (target.name === 'f') {
    distance = Number(target.value);
  } else return;
  draw();
});

addEventListener('hashchange', () => {
  const index = readUrl();
  if (index >= 0 && index !== month) { month = index; draw(); }
});

async function start() {
  const fromUrl = readUrl();
  if (fromUrl >= 0) month = fromUrl;
  drawControls();
  retireDatedLinks();
  try {
    const [eventData, birds] = await Promise.all([load('/data/events.json'), load('/data/birds.json')]);
    events = eventData;
    const guide = new Map(birds.map(b => [b.name, b]));
    $('list').innerHTML = events.map(e => eventRow(e, guide)).join('');
  } catch (err) {
    console.error(err);
    $('h').textContent = 'The events could not be loaded';
    $('s').textContent = 'Check your connection and reload the page.';
    return;
  }
  rows = [...$('list').children];
  draw();
  const first = events.findIndex(e => atBest(e, month));
  if (first >= 0) rows[first].open = true;
}
start();
