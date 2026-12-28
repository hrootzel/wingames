export const SUIT_PATHS = {
  diamonds: 'M50 1 89 50 50 99 11 50Z',
  hearts: 'M50 94C41 84 3 55 3 30C3 1 37 -2 50 21C63 -2 97 1 97 30C97 55 59 84 50 94Z',
  spades: 'M50 2C36 20 4 38 4 58C4 81 32 88 46 67Q45 86 31 97H69Q55 86 54 67C68 88 96 81 96 58C96 38 64 20 50 2Z',
  clubs: 'M50 3C26 3 20 30 36 44C10 31 -8 60 9 77C20 88 38 84 46 68Q45 86 31 97H69Q55 86 54 68C62 84 80 88 91 77C108 60 90 31 64 44C80 30 74 3 50 3Z',
};

export function suitIcon(suit, className) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', SUIT_PATHS[suit]);
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}
