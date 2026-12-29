// Where tapping a bird goes. Phones try the Merlin app first; everything else uses All About Birds.
// Merlin is registered to open merlinbirds.org links, without "www".

export function deviceKind({ userAgent, maxTouchPoints = 0 }) {
  if (/Android/.test(userAgent)) {
    // Browsers inside other apps often can't open app links.
    return /; wv\)|Instagram|FBAN|FBAV/.test(userAgent) ? 'other' : 'android';
  }
  // iPads describe themselves as Macs, but Macs have no touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ios';
  return 'other';
}

export function guideLink({ ebird_code, guide_url }, device) {
  const merlin = `merlinbirds.org/species/${ebird_code}`;
  if (device === 'ios') return `https://${merlin}`;
  if (device === 'android') {
    return `intent://${merlin}#Intent;scheme=https;package=com.labs.merlinbirdid.app;`
      + `S.browser_fallback_url=${encodeURIComponent(guide_url)};end`;
  }
  return guide_url;
}
