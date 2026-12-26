// A single half of each court is drawn in a 100 x 62 space.
// The second impression is rotated around the midpoint of the full portrait.
const jack = `
  <!-- Cropped hair, turned-up cap and swept feather -->
  <path fill="var(--ink)" d="M32 18H70V48H55L40 35Z"/>
  <path fill="var(--paper)" stroke="var(--ink)" stroke-width="2"
    d="M33 18H52V31L59 40 46 47 43 40H31V32H25Z"/>
  <path fill="var(--ink)" d="M34 23H46L34 27ZM30 34H39L31 36ZM48 17H61V36L48 27Z"/>
  <path fill="var(--lead)" d="M20 20L38 4H65L75 20Z"/>
  <path fill="var(--gold)" d="M19 16H69V21H19ZM57 16Q63 0 85 0L75 10Z"/>
  <path fill="var(--ink)" d="M64 16L83 2 73 13Z"/>
  <path fill="var(--accent)" d="M43 44L69 34 81 62H33Z"/>
  <path fill="var(--gold)" d="M60 40L69 36 77 62H68Z"/>
  <!-- Poleaxe -->
  <path fill="var(--ink)" d="M10 8H15V62H10ZM0 24L12 16 22 23 12 30Z"/>
  <path fill="var(--lead)" d="M14 14Q18 18 22 14V32Q18 30 14 27Z"/>
  <path fill="var(--gold)" d="M6 12L12 2 18 12 12 18Z"/>
`;

const queen = `
  <!-- Crescent veil and pointed tiara -->
  <path fill="var(--lead)" d="M44 13A33 33 0 0 1 77 46V62H48Z"/>
  <path fill="var(--gold)" d="M51 17Q74 24 70 55L57 44Z"/>
  <path fill="var(--paper)" stroke="var(--ink)" stroke-width="2"
    d="M33 16H54L59 42 46 51 42 39H31V31H26Z"/>
  <path fill="var(--ink)" d="M32 22H44L36 26ZM46 15H59L60 36Z"/>
  <path fill="var(--red)" d="M30 33H38L34 36H31Z"/>
  <circle fill="var(--gold)" cx="53" cy="32" r="4"/>
  <path fill="var(--gold)" d="M31 18L23 2 38 10 45 0 52 10 68 2 59 18Z"/>
  <path fill="var(--ink)" d="M30 16H60V20H30Z"/>
  <path fill="var(--red)" d="M40 13L45 6 50 13Z"/>
  <path fill="var(--accent)" d="M22 48L41 42 52 52 65 39 84 62H22Z"/>
  <path fill="var(--gold)" d="M34 44L40 42 53 53 66 39 70 43 53 62Z"/>
  <!-- Four-petal rose -->
  <path fill="var(--ink)" d="M11 30H14V62H11ZM13 46Q13 35 24 35Q24 46 13 46ZM12 51Q1 51 1 41Q12 41 12 51Z"/>
  <g fill="var(--red)">
    <circle cx="12" cy="16" r="6"/><circle cx="12" cy="30" r="6"/>
    <circle cx="6" cy="23" r="6"/><circle cx="18" cy="23" r="6"/>
  </g>
  <circle fill="var(--gold)" cx="12" cy="23" r="5"/>
`;

const king = `
  <!-- Battlement crown, angular beard and broadsword -->
  <path fill="var(--lead)" d="M34 13H70V50H34Z"/>
  <path fill="var(--paper)" stroke="var(--ink)" stroke-width="2"
    d="M33 15H53V42L32 48V32H26Z"/>
  <path fill="var(--ink)" d="M34 21H46L34 25ZM31 35L49 29V42L31 51V39H40ZM51 16H58V41L51 46Z"/>
  <path fill="var(--gold)" d="M20 1H76L65 16H30Z"/>
  <path fill="var(--ink)" d="M30 14H66V18H30ZM33 1H38V10H33ZM45 1H50V10H45ZM57 1H62V10H57Z"/>
  <path fill="var(--red)" d="M20 1H29V14ZM67 1H76L67 14Z"/>
  <path fill="var(--accent)" d="M13 62L28 43 40 51 66 37 76 62Z"/>
  <path fill="var(--gold)" d="M57 42L64 38 69 62H62Z"/>
  <path fill="var(--paper)" stroke="var(--ink)" stroke-width="2.5" d="M6 49V14L13 3 20 14V49Z"/>
  <path fill="var(--stone)" d="M13 6L19 15V48H13Z"/>
  <path fill="var(--ink)" d="M10 49H16V62H10Z"/>
  <path fill="var(--gold)" d="M1 46H25V52H1Z"/>
`;

const courts = { 11: jack, 12: queen, 13: king };
const templates = new Map();

export function courtPortrait(rank) {
  if (!Object.hasOwn(courts, rank)) return null;
  if (!templates.has(rank)) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 124');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<g>
      <path fill="var(--lead)" d="M0 62V53L22 44 45 62ZM55 62L84 33H100V62Z"/>
      <path fill="var(--accent)" d="M78 32V8H96V32Z"/>
      <circle fill="var(--gold)" cx="87" cy="20" r="7"/>
      ${courts[rank]}
      <path fill="var(--gold)" d="M0 54H24V62H0ZM74 45H100V62H74Z"/>
      <path fill="var(--lead)" d="M0 58H24L48 62H0ZM63 62L100 33V62Z"/>
    </g>`;
    const lower = svg.firstElementChild.cloneNode(true);
    lower.setAttribute('transform', 'rotate(180 50 62)');
    svg.append(lower);
    // Join the two halves with a continuous diagonal sash.
    svg.insertAdjacentHTML('beforeend', '<path fill="var(--paper)" d="M36 62L78 33H100L64 62 22 91H0Z"/>');
    templates.set(rank, svg);
  }
  return templates.get(rank).cloneNode(true);
}
