// Opening and closing an event. Follows the accordion recipe in emilkowalski/skills (emil-design-eng):
// measured height plus opacity, strong ease-out, and a slightly faster exit.
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const OPEN_MS = 250;
const CLOSE_MS = 200;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Returns a function that opens or closes the event at once, dropping any animation in progress.
export function animateAccordion(row, beforeOpen) {
  const panel = row.querySelector('.panel');
  let running = null;

  row.querySelector('summary').addEventListener('click', event => {
    // Keyboard and screen reader activation (detail 0) toggles at once, as the browser does by default.
    if (event.detail === 0 && !running) return;
    event.preventDefault();

    const opening = !row.open || row.classList.contains('closing');
    // Start from wherever the panel is now, so a second tap midway turns it around.
    const from = row.open
      ? { height: panel.getBoundingClientRect().height, opacity: getComputedStyle(panel).opacity }
      : { height: 0, opacity: 0 };
    running?.cancel();

    if (opening) beforeOpen(row);
    row.open = true;
    row.classList.toggle('closing', !opening);

    // Long events run far past the screen. Only the visible part needs to move.
    const visible = Math.max(0, innerHeight - panel.getBoundingClientRect().top);
    const tallest = Math.min(panel.offsetHeight, visible);
    const to = { height: opening ? tallest : 0, opacity: opening ? 1 : 0 };
    const frame = ({ height, opacity }) => reducedMotion.matches
      ? { opacity }
      : { height: `${Math.min(height, tallest)}px`, opacity };

    panel.classList.add('moving');
    const animation = running = panel.animate([frame(from), frame(to)], {
      duration: opening ? OPEN_MS : CLOSE_MS,
      easing: EASE_OUT,
      fill: 'forwards', // holds the last frame until the panel is closed below
    });
    animation.onfinish = () => {
      if (!opening) row.open = false;
      row.classList.remove('closing');
      panel.classList.remove('moving');
      animation.cancel();
      running = null;
    };
  });

  return open => {
    running?.cancel();
    running = null;
    row.classList.remove('closing');
    panel.classList.remove('moving');
    if (open) beforeOpen(row);
    row.open = open;
  };
}
