const masqueSuits = {
  spades: 'M0 -15C-4 -10 -14 -4 -14 2C-14 10 -6 12 -2 7L-6 14H6L2 7C6 12 14 10 14 2C14 -4 4 -10 0 -15',
  hearts: 'M0 14C-2 11 -14 3 -14 -5C-14 -14 -4 -16 0 -9C4 -16 14 -14 14 -5C14 3 2 11 0 14',
  clubs: 'M-5 -3A8 8 0 1 1 5 -3A7.5 7.5 0 1 1 2 7L6 14H-6L-2 7A7.5 7.5 0 1 1 -5 -3',
  diamonds: 'M0 -16L12 0L0 16L-12 0Z',
};

export function masqueSuitIcon(suit, className) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-16 -16 32 32');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path fill="currentColor" d="${masqueSuits[suit]}"/>`;
  return svg;
}

const templates = new Map();

export function masquePortrait({ value, suit }) {
  const art = portraits[value]?.[suit];
  if (!art) return null;
  if (!templates.has(art)) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 204 280');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = `<g>${art}</g>`;
    const lower = svg.firstElementChild.cloneNode(true);
    lower.setAttribute('transform', 'rotate(180 102 140)');
    svg.append(lower);
    templates.set(art, svg);
  }
  return templates.get(art).cloneNode(true);
}

// Only the upper half is stored. Each card gets its own rotated copy.
const portraits = {
  11: {
    clubs: `
      <path d="M20 140V50L76 40L136 35L184 51V140Z" fill="#74b7ba" stroke="#201a26" stroke-width="3" />
      <path fill="#277a71" d="M22 138V51L68 44L37 108L83 60L117 140Z" />
      <path d="M34 140L57 95L97 81L149 90L184 119V140Z" fill="#f37c39" stroke="#201a26" stroke-width="3" />
      <path fill="#201a26" d="M43 124L65 96L80 120L62 140ZM80 120L99 92L117 117L101 140ZM117 117L141 93L157 119L136 140ZM157 119L172 112L183 122V140Z" />
      <path fill="#ffbe29" d="M62 140L80 120L101 140ZM117 117L99 92L141 93ZM136 140L157 119L176 140Z" />
      <g transform="rotate(-7 101 68)">
        <path d="M65 42L110 25L141 49L128 78L97 104L65 80Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
        <path d="M97 36L129 34L141 51L126 79L97 104L103 79L88 76L101 61Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
        <path fill="#201a26" d="M61 49L96 54L139 42L135 65L105 69L97 61L90 69L69 65Z" />
        <g transform="translate(80 59) rotate(7)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="0" cy="0" r="5" fill="#201a26" />
          <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(116 56) rotate(-9)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="0" cy="0" r="5" fill="#201a26" />
          <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M97 59L86 76L104 79" fill="#ffbe29" stroke="#201a26" stroke-width="2.3" />
        <path fill="#c72436" d="M82 81Q101 91 118 76Q102 102 82 81" />
      </g>
      <path d="M51 47L69 33Q86 -6 136 23L149 39L105 46Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
      <path d="M67 37L137 25L145 34L68 44Z" fill="#f37c39" stroke="#201a26" stroke-width="3" />
      <circle cx="102" cy="26" r="10" fill="#201a26" />
      <circle cx="102" cy="26" r="8" fill="#ffbe29" />
      <path d="M100 87L31 130L24 116L97 84Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
      <path d="M94 87L28 120" fill="none" stroke="#fff8e5" stroke-width="2" />
      <path d="M50 113L45 103Q45 97 50 99L57 106L54 97Q55 91 60 95L70 108L58 119Z" fill="#ffdfac" stroke="#201a26" stroke-width="2" />
      <path d="M144 63L166 59L160 100Q150 111 145 101Q142 94 155 92L158 73L147 76L141 90Q130 97 130 89Q131 84 140 82Z" fill="#201a26" stroke="#201a26" stroke-width="2" />
      <circle cx="40" cy="67" r="18" fill="#201a26" />
      <circle cx="40" cy="67" r="16" fill="#fff8e5" />
      <g transform="translate(40 67) scale(.84)">
        <path fill="#201a26" d="M-5 -3A8 8 0 1 1 5 -3A7.5 7.5 0 1 1 2 7L6 14H-6L-2 7A7.5 7.5 0 1 1 -5 -3" />
      </g>
    `,
    diamonds: `
      <path d="M20 140V50L76 40L136 35L184 51V140Z" fill="#f1aa66" stroke="#201a26" stroke-width="3" />
      <path fill="#b62d46" d="M22 138V51L68 44L37 108L83 60L117 140Z" />
      <path d="M34 140L57 95L97 81L149 90L184 119V140Z" fill="#555cb1" stroke="#201a26" stroke-width="3" />
      <path fill="#201a26" d="M43 124L65 96L80 120L62 140ZM80 120L99 92L117 117L101 140ZM117 117L141 93L157 119L136 140ZM157 119L172 112L183 122V140Z" />
      <path fill="#ffbe29" d="M62 140L80 120L101 140ZM117 117L99 92L141 93ZM136 140L157 119L176 140Z" />
      <g transform="rotate(3 101 68)">
        <path d="M65 42L110 25L141 49L128 78L97 104L65 80Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
        <path d="M97 36L129 34L141 51L126 79L97 104L103 79L88 76L101 61Z" fill="#ffa89b" stroke="#201a26" stroke-width="3" />
        <path fill="#201a26" d="M61 49L96 54L139 42L135 65L105 69L97 61L90 69L69 65Z" />
        <g transform="translate(80 59) rotate(7)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="1" cy="0" r="5" fill="#201a26" />
          <circle cx="0" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(116 56) rotate(-9)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="1" cy="0" r="5" fill="#201a26" />
          <circle cx="0" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M97 59L86 76L104 79" fill="#ffbe29" stroke="#201a26" stroke-width="2.3" />
        <path fill="#c72436" d="M82 81Q101 91 118 76Q102 102 82 81" />
      </g>
      <path d="M51 47L69 33Q86 -6 136 23L149 39L105 46Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
      <path d="M67 37L137 25L145 34L68 44Z" fill="#555cb1" stroke="#201a26" stroke-width="3" />
      <circle cx="102" cy="26" r="10" fill="#201a26" />
      <circle cx="102" cy="26" r="8" fill="#ffbe29" />
      <path d="M175 62L182 70L115 124L105 115Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
      <path d="M91 111C81 100 61 108 66 122Q48 122 45 140H115C125 126 119 103 106 109Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <circle cx="93" cy="129" r="10" fill="#201a26" />
      <circle cx="93" cy="129" r="8" fill="#201a26" />
      <path d="M93 129L179 66" fill="none" stroke="#fff8e5" stroke-width="1.7" />
      <path d="M141 84L152 79L161 94L148 102L144 94L137 96Z" fill="#ffdfac" stroke="#201a26" stroke-width="2" />
      <circle cx="40" cy="67" r="18" fill="#201a26" />
      <circle cx="40" cy="67" r="16" fill="#fff8e5" />
      <g transform="translate(40 67) scale(.84)">
        <path fill="#c72436" d="M0 -16L12 0L0 16L-12 0Z" />
      </g>
    `,
    hearts: `
      <path d="M20 140V50L76 40L136 35L184 51V140Z" fill="#f1aa66" stroke="#201a26" stroke-width="3" />
      <path fill="#e54239" d="M22 138V51L68 44L37 108L83 60L117 140Z" />
      <path d="M34 140L57 95L97 81L149 90L184 119V140Z" fill="#3d9585" stroke="#201a26" stroke-width="3" />
      <path fill="#201a26" d="M43 124L65 96L80 120L62 140ZM80 120L99 92L117 117L101 140ZM117 117L141 93L157 119L136 140ZM157 119L172 112L183 122V140Z" />
      <path fill="#ffbe29" d="M62 140L80 120L101 140ZM117 117L99 92L141 93ZM136 140L157 119L176 140Z" />
      <g transform="rotate(6 101 68)">
        <path d="M65 42L110 25L141 49L128 78L97 104L65 80Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
        <path d="M97 36L129 34L141 51L126 79L97 104L103 79L88 76L101 61Z" fill="#ffa89b" stroke="#201a26" stroke-width="3" />
        <path fill="#201a26" d="M61 49L96 54L139 42L135 65L105 69L97 61L90 69L69 65Z" />
        <g transform="translate(80 59) rotate(7)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-1" cy="0" r="5" fill="#201a26" />
          <circle cx="-2" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(116 56) rotate(-9)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-1" cy="0" r="5" fill="#201a26" />
          <circle cx="-2" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M97 59L86 76L104 79" fill="#ffbe29" stroke="#201a26" stroke-width="2.3" />
        <path fill="#c72436" d="M82 81Q101 91 118 76Q102 102 82 81" />
      </g>
      <path d="M51 47L83 12L107 27L142 8L133 32L148 42L99 49Z" fill="#e54239" stroke="#201a26" stroke-width="3" />
      <path d="M83 12L101 48L107 27L142 8L119 46L100 48Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <circle cx="144" cy="10" r="7" fill="#201a26" />
      <circle cx="144" cy="10" r="5" fill="#3d9585" />
      <path d="M175 62L182 70L115 124L105 115Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
      <path d="M91 111C81 100 61 108 66 122Q48 122 45 140H115C125 126 119 103 106 109Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <circle cx="93" cy="129" r="10" fill="#201a26" />
      <circle cx="93" cy="129" r="8" fill="#201a26" />
      <path d="M93 129L179 66" fill="none" stroke="#fff8e5" stroke-width="1.7" />
      <path d="M141 84L152 79L161 94L148 102L144 94L137 96Z" fill="#ffdfac" stroke="#201a26" stroke-width="2" />
      <circle cx="40" cy="67" r="18" fill="#201a26" />
      <circle cx="40" cy="67" r="16" fill="#fff8e5" />
      <g transform="translate(40 67) scale(.84)">
        <path fill="#c72436" d="M0 14C-2 11 -14 3 -14 -5C-14 -14 -4 -16 0 -9C4 -16 14 -14 14 -5C14 3 2 11 0 14" />
      </g>
    `,
    spades: `
      <path d="M20 140V50L76 40L136 35L184 51V140Z" fill="#74b7ba" stroke="#201a26" stroke-width="3" />
      <path fill="#3459a2" d="M22 138V51L68 44L37 108L83 60L117 140Z" />
      <path d="M34 140L57 95L97 81L149 90L184 119V140Z" fill="#e24934" stroke="#201a26" stroke-width="3" />
      <path fill="#201a26" d="M43 124L65 96L80 120L62 140ZM80 120L99 92L117 117L101 140ZM117 117L141 93L157 119L136 140ZM157 119L172 112L183 122V140Z" />
      <path fill="#ffbe29" d="M62 140L80 120L101 140ZM117 117L99 92L141 93ZM136 140L157 119L176 140Z" />
      <g transform="rotate(-4 101 68)">
        <path d="M65 42L110 25L141 49L128 78L97 104L65 80Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
        <path d="M97 36L129 34L141 51L126 79L97 104L103 79L88 76L101 61Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
        <path fill="#201a26" d="M61 49L96 54L139 42L135 65L105 69L97 61L90 69L69 65Z" />
        <g transform="translate(80 59) rotate(7)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-2" cy="0" r="5" fill="#201a26" />
          <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(116 56) rotate(-9)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-2" cy="0" r="5" fill="#201a26" />
          <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M97 59L86 76L104 79" fill="#ffbe29" stroke="#201a26" stroke-width="2.3" />
        <path fill="#c72436" d="M82 81Q101 91 118 76Q102 102 82 81" />
      </g>
      <path d="M51 47L83 12L107 27L142 8L133 32L148 42L99 49Z" fill="#3459a2" stroke="#201a26" stroke-width="3" />
      <path d="M83 12L101 48L107 27L142 8L119 46L100 48Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <circle cx="144" cy="10" r="7" fill="#201a26" />
      <circle cx="144" cy="10" r="5" fill="#e24934" />
      <path d="M100 87L31 130L24 116L97 84Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
      <path d="M94 87L28 120" fill="none" stroke="#fff8e5" stroke-width="2" />
      <path d="M50 113L45 103Q45 97 50 99L57 106L54 97Q55 91 60 95L70 108L58 119Z" fill="#ffdfac" stroke="#201a26" stroke-width="2" />
      <path d="M144 63L166 59L160 100Q150 111 145 101Q142 94 155 92L158 73L147 76L141 90Q130 97 130 89Q131 84 140 82Z" fill="#201a26" stroke="#201a26" stroke-width="2" />
      <circle cx="40" cy="67" r="18" fill="#201a26" />
      <circle cx="40" cy="67" r="16" fill="#fff8e5" />
      <g transform="translate(40 67) scale(.84)">
        <path fill="#201a26" d="M0 -15C-4 -10 -14 -4 -14 2C-14 10 -6 12 -2 7L-6 14H6L2 7C6 12 14 10 14 2C14 -4 4 -10 0 -15" />
      </g>
    `,
  },
  12: {
    clubs: `
      <path d="M24 140Q13 103 41 75C52 30 71 12 99 14Q146 7 155 63L178 140Z" fill="#277a71" stroke="#201a26" stroke-width="3" />
      <path d="M30 135Q23 74 83 33Q44 101 68 130M120 22Q183 76 129 130" fill="none" stroke="#201a26" stroke-width="3" />
      <path d="M23 140Q27 100 81 96L126 89Q169 97 182 140Z" fill="#f37c39" stroke="#201a26" stroke-width="3" />
      <path d="M47 140Q68 87 99 126Q123 94 148 140Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
      <path fill="#277a71" d="M66 140Q82 115 98 140Q123 113 132 140Z" />
      <g transform="rotate(6 90 65)">
        <path d="M52 70C45 4 137 7 131 66Q133 95 92 110Q59 107 52 70Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
        <path d="M88 22C139 14 153 89 92 110Q107 93 89 84L74 79Q101 59 88 22Z" fill="#ffa89b" stroke="#201a26" stroke-width="3" />
        <path d="M89 24Q101 45 134 49Q142 12 91 16Q50 9 48 71Q55 36 89 24Z" fill="#2f407d" stroke="#201a26" stroke-width="3" />
        <path d="M56 54Q74 44 83 54M96 48Q107 37 124 49" fill="none" stroke="#201a26" stroke-width="2.5" />
        <path d="M79 89Q86 82 95 87L108 82Q103 100 79 89Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M84 90L103 88" fill="none" stroke="#201a26" stroke-width="1.5" />
        <g transform="translate(69 62) rotate(9)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="0" cy="0" r="5" fill="#201a26" />
          <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(111 57) rotate(-11)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="0" cy="0" r="5" fill="#201a26" />
          <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(24 7) scale(.79 .83)">
          <path d="M58 37L64 12L79 21L94 5L108 20L126 9L124 33Q90 17 58 37Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
          <circle cx="93" cy="18" r="6" fill="#201a26" />
          <circle cx="93" cy="18" r="4" fill="#f37c39" />
        </g>
      </g>
      <circle cx="62" cy="104" r="5.7" fill="#201a26" />
      <circle cx="62" cy="104" r="3.7" fill="#fff8e5" />
      <circle cx="71" cy="109.96315251092399" r="5.7" fill="#201a26" />
      <circle cx="71" cy="109.96315251092399" r="3.7" fill="#fff8e5" />
      <circle cx="80" cy="114.79034430458557" r="5.7" fill="#201a26" />
      <circle cx="80" cy="114.79034430458557" r="3.7" fill="#fff8e5" />
      <circle cx="89" cy="117.56201140165571" r="5.7" fill="#201a26" />
      <circle cx="89" cy="117.56201140165571" r="3.7" fill="#fff8e5" />
      <circle cx="98" cy="117.75016043992666" r="5.7" fill="#201a26" />
      <circle cx="98" cy="117.75016043992666" r="3.7" fill="#fff8e5" />
      <circle cx="107" cy="115.31894965347426" r="5.7" fill="#201a26" />
      <circle cx="107" cy="115.31894965347426" r="3.7" fill="#fff8e5" />
      <circle cx="116" cy="110.73151660984108" r="5.7" fill="#201a26" />
      <circle cx="116" cy="110.73151660984108" r="3.7" fill="#fff8e5" />
      <circle cx="125" cy="104.86175204401879" r="5.7" fill="#201a26" />
      <circle cx="125" cy="104.86175204401879" r="3.7" fill="#fff8e5" />
      <path d="M148 137L154 97L160 98L158 136Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M136 58C152 11 195 39 185 85C174 131 124 106 136 58Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M142 58C155 26 186 40 179 81C168 117 132 98 142 58Z" fill="#277a71" stroke="#201a26" stroke-width="3" />
      <path d="M146 51Q173 27 178 60L162 74L171 77L151 94L146 82L155 74L144 67Z" fill="#83cbb5" stroke="#201a26" stroke-width="2" />
      <g transform="translate(161 59) rotate(-12)">
        <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
        <circle cx="0" cy="0" r="5" fill="#201a26" />
        <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
      </g>
      <path fill="#c72436" d="M150 80L165 79L159 85Z" />
      <circle cx="32" cy="62" r="18" fill="#201a26" />
      <circle cx="32" cy="62" r="16" fill="#fff8e5" />
      <g transform="translate(32 62) scale(.84)">
        <path fill="#201a26" d="M-5 -3A8 8 0 1 1 5 -3A7.5 7.5 0 1 1 2 7L6 14H-6L-2 7A7.5 7.5 0 1 1 -5 -3" />
      </g>
    `,
    diamonds: `
      <path d="M24 140Q13 103 41 75C52 30 71 12 99 14Q146 7 155 63L178 140Z" fill="#b62d46" stroke="#201a26" stroke-width="3" />
      <path d="M30 135Q23 74 83 33Q44 101 68 130M120 22Q183 76 129 130" fill="none" stroke="#201a26" stroke-width="3" />
      <path d="M23 140Q27 100 81 96L126 89Q169 97 182 140Z" fill="#555cb1" stroke="#201a26" stroke-width="3" />
      <path d="M47 140Q68 87 99 126Q123 94 148 140Z" fill="#f38880" stroke="#201a26" stroke-width="3" />
      <path fill="#b62d46" d="M66 140Q82 115 98 140Q123 113 132 140Z" />
      <g transform="rotate(-7 90 65)">
        <path d="M52 70C45 4 137 7 131 66Q133 95 92 110Q59 107 52 70Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M88 22C139 14 153 89 92 110Q107 93 89 84L74 79Q101 59 88 22Z" fill="#ac8adb" stroke="#201a26" stroke-width="3" />
        <path d="M89 24Q101 45 134 49Q142 12 91 16Q50 9 48 71Q55 36 89 24Z" fill="#f7813c" stroke="#201a26" stroke-width="3" />
        <path d="M56 54Q74 44 83 54M96 48Q107 37 124 49" fill="none" stroke="#201a26" stroke-width="2.5" />
        <path d="M79 89Q86 82 95 87L108 82Q103 100 79 89Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M84 90L103 88" fill="none" stroke="#201a26" stroke-width="1.5" />
        <path d="M56 61Q68 75 82 61M98 57Q109 74 126 55M63 66L61 71M70 68V73M105 63L104 68M114 64L116 69" fill="none" stroke="#201a26" stroke-width="2.7" />
        <g transform="translate(24 7) scale(.79 .83)">
          <path d="M58 37L64 12L79 21L94 5L108 20L126 9L124 33Q90 17 58 37Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
          <circle cx="93" cy="18" r="6" fill="#201a26" />
          <circle cx="93" cy="18" r="4" fill="#555cb1" />
        </g>
      </g>
      <circle cx="62" cy="104" r="5.7" fill="#201a26" />
      <circle cx="62" cy="104" r="3.7" fill="#fff8e5" />
      <circle cx="71" cy="109.96315251092399" r="5.7" fill="#201a26" />
      <circle cx="71" cy="109.96315251092399" r="3.7" fill="#fff8e5" />
      <circle cx="80" cy="114.79034430458557" r="5.7" fill="#201a26" />
      <circle cx="80" cy="114.79034430458557" r="3.7" fill="#fff8e5" />
      <circle cx="89" cy="117.56201140165571" r="5.7" fill="#201a26" />
      <circle cx="89" cy="117.56201140165571" r="3.7" fill="#fff8e5" />
      <circle cx="98" cy="117.75016043992666" r="5.7" fill="#201a26" />
      <circle cx="98" cy="117.75016043992666" r="3.7" fill="#fff8e5" />
      <circle cx="107" cy="115.31894965347426" r="5.7" fill="#201a26" />
      <circle cx="107" cy="115.31894965347426" r="3.7" fill="#fff8e5" />
      <circle cx="116" cy="110.73151660984108" r="5.7" fill="#201a26" />
      <circle cx="116" cy="110.73151660984108" r="3.7" fill="#fff8e5" />
      <circle cx="125" cy="104.86175204401879" r="5.7" fill="#201a26" />
      <circle cx="125" cy="104.86175204401879" r="3.7" fill="#fff8e5" />
      <path d="M23 140C18 117 48 99 48 69Q51 58 57 77L57 88Q65 72 69 86L57 114L42 140Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
      <path d="M57 88L50 104M46 88L41 100" fill="none" stroke="#201a26" stroke-width="2" />
      <circle cx="141" cy="77" r="10" fill="#201a26" />
      <circle cx="141" cy="77" r="8" fill="#ffbe29" />
      <path d="M141 86Q119 112 141 113Q159 112 141 86Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
      <circle cx="165" cy="58" r="18" fill="#201a26" />
      <circle cx="165" cy="58" r="16" fill="#fff8e5" />
      <g transform="translate(165 58) scale(.84)">
        <path fill="#c72436" d="M0 -16L12 0L0 16L-12 0Z" />
      </g>
    `,
    hearts: `
      <path d="M24 140Q13 103 41 75C52 30 71 12 99 14Q146 7 155 63L178 140Z" fill="#e54239" stroke="#201a26" stroke-width="3" />
      <path d="M30 135Q23 74 83 33Q44 101 68 130M120 22Q183 76 129 130" fill="none" stroke="#201a26" stroke-width="3" />
      <path d="M23 140Q27 100 81 96L126 89Q169 97 182 140Z" fill="#3d9585" stroke="#201a26" stroke-width="3" />
      <path d="M47 140Q68 87 99 126Q123 94 148 140Z" fill="#bb8dce" stroke="#201a26" stroke-width="3" />
      <path fill="#e54239" d="M66 140Q82 115 98 140Q123 113 132 140Z" />
      <g transform="rotate(-10 90 65)">
        <path d="M52 70C45 4 137 7 131 66Q133 95 92 110Q59 107 52 70Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M88 22C139 14 153 89 92 110Q107 93 89 84L74 79Q101 59 88 22Z" fill="#ac8adb" stroke="#201a26" stroke-width="3" />
        <path d="M89 24Q101 45 134 49Q142 12 91 16Q50 9 48 71Q55 36 89 24Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
        <path d="M56 54Q74 44 83 54M96 48Q107 37 124 49" fill="none" stroke="#201a26" stroke-width="2.5" />
        <path d="M79 89Q86 82 95 87L108 82Q103 100 79 89Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M84 90L103 88" fill="none" stroke="#201a26" stroke-width="1.5" />
        <path d="M56 61Q68 75 82 61M98 57Q109 74 126 55M63 66L61 71M70 68V73M105 63L104 68M114 64L116 69" fill="none" stroke="#201a26" stroke-width="2.7" />
        <g transform="translate(24 7) scale(.79 .83)">
          <path d="M58 37L64 12L79 21L94 5L108 20L126 9L124 33Q90 17 58 37Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
          <circle cx="93" cy="18" r="6" fill="#201a26" />
          <circle cx="93" cy="18" r="4" fill="#3d9585" />
        </g>
      </g>
      <circle cx="62" cy="104" r="5.7" fill="#201a26" />
      <circle cx="62" cy="104" r="3.7" fill="#fff8e5" />
      <circle cx="71" cy="109.96315251092399" r="5.7" fill="#201a26" />
      <circle cx="71" cy="109.96315251092399" r="3.7" fill="#fff8e5" />
      <circle cx="80" cy="114.79034430458557" r="5.7" fill="#201a26" />
      <circle cx="80" cy="114.79034430458557" r="3.7" fill="#fff8e5" />
      <circle cx="89" cy="117.56201140165571" r="5.7" fill="#201a26" />
      <circle cx="89" cy="117.56201140165571" r="3.7" fill="#fff8e5" />
      <circle cx="98" cy="117.75016043992666" r="5.7" fill="#201a26" />
      <circle cx="98" cy="117.75016043992666" r="3.7" fill="#fff8e5" />
      <circle cx="107" cy="115.31894965347426" r="5.7" fill="#201a26" />
      <circle cx="107" cy="115.31894965347426" r="3.7" fill="#fff8e5" />
      <circle cx="116" cy="110.73151660984108" r="5.7" fill="#201a26" />
      <circle cx="116" cy="110.73151660984108" r="3.7" fill="#fff8e5" />
      <circle cx="125" cy="104.86175204401879" r="5.7" fill="#201a26" />
      <circle cx="125" cy="104.86175204401879" r="3.7" fill="#fff8e5" />
      <path d="M23 140C18 117 48 99 48 69Q51 58 57 77L57 88Q65 72 69 86L57 114L42 140Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
      <path d="M57 88L50 104M46 88L41 100" fill="none" stroke="#201a26" stroke-width="2" />
      <circle cx="141" cy="77" r="10" fill="#201a26" />
      <circle cx="141" cy="77" r="8" fill="#ffbe29" />
      <path d="M141 86Q119 112 141 113Q159 112 141 86Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
      <circle cx="165" cy="58" r="18" fill="#201a26" />
      <circle cx="165" cy="58" r="16" fill="#fff8e5" />
      <g transform="translate(165 58) scale(.84)">
        <path fill="#c72436" d="M0 14C-2 11 -14 3 -14 -5C-14 -14 -4 -16 0 -9C4 -16 14 -14 14 -5C14 3 2 11 0 14" />
      </g>
    `,
    spades: `
      <path d="M24 140Q13 103 41 75C52 30 71 12 99 14Q146 7 155 63L178 140Z" fill="#3459a2" stroke="#201a26" stroke-width="3" />
      <path d="M30 135Q23 74 83 33Q44 101 68 130M120 22Q183 76 129 130" fill="none" stroke="#201a26" stroke-width="3" />
      <path d="M23 140Q27 100 81 96L126 89Q169 97 182 140Z" fill="#e24934" stroke="#201a26" stroke-width="3" />
      <path d="M47 140Q68 87 99 126Q123 94 148 140Z" fill="#ac8adb" stroke="#201a26" stroke-width="3" />
      <path fill="#3459a2" d="M66 140Q82 115 98 140Q123 113 132 140Z" />
      <g transform="rotate(0 90 65)">
        <path d="M52 70C45 4 137 7 131 66Q133 95 92 110Q59 107 52 70Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M88 22C139 14 153 89 92 110Q107 93 89 84L74 79Q101 59 88 22Z" fill="#ffa89b" stroke="#201a26" stroke-width="3" />
        <path d="M89 24Q101 45 134 49Q142 12 91 16Q50 9 48 71Q55 36 89 24Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
        <path d="M56 54Q74 44 83 54M96 48Q107 37 124 49" fill="none" stroke="#201a26" stroke-width="2.5" />
        <path d="M79 89Q86 82 95 87L108 82Q103 100 79 89Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M84 90L103 88" fill="none" stroke="#201a26" stroke-width="1.5" />
        <g transform="translate(69 62) rotate(9)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-2" cy="0" r="5" fill="#201a26" />
          <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(111 57) rotate(-11)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-2" cy="0" r="5" fill="#201a26" />
          <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(24 7) scale(.79 .83)">
          <path d="M58 37L64 12L79 21L94 5L108 20L126 9L124 33Q90 17 58 37Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
          <circle cx="93" cy="18" r="6" fill="#201a26" />
          <circle cx="93" cy="18" r="4" fill="#e24934" />
        </g>
      </g>
      <circle cx="62" cy="104" r="5.7" fill="#201a26" />
      <circle cx="62" cy="104" r="3.7" fill="#fff8e5" />
      <circle cx="71" cy="109.96315251092399" r="5.7" fill="#201a26" />
      <circle cx="71" cy="109.96315251092399" r="3.7" fill="#fff8e5" />
      <circle cx="80" cy="114.79034430458557" r="5.7" fill="#201a26" />
      <circle cx="80" cy="114.79034430458557" r="3.7" fill="#fff8e5" />
      <circle cx="89" cy="117.56201140165571" r="5.7" fill="#201a26" />
      <circle cx="89" cy="117.56201140165571" r="3.7" fill="#fff8e5" />
      <circle cx="98" cy="117.75016043992666" r="5.7" fill="#201a26" />
      <circle cx="98" cy="117.75016043992666" r="3.7" fill="#fff8e5" />
      <circle cx="107" cy="115.31894965347426" r="5.7" fill="#201a26" />
      <circle cx="107" cy="115.31894965347426" r="3.7" fill="#fff8e5" />
      <circle cx="116" cy="110.73151660984108" r="5.7" fill="#201a26" />
      <circle cx="116" cy="110.73151660984108" r="3.7" fill="#fff8e5" />
      <circle cx="125" cy="104.86175204401879" r="5.7" fill="#201a26" />
      <circle cx="125" cy="104.86175204401879" r="3.7" fill="#fff8e5" />
      <path d="M148 137L154 97L160 98L158 136Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M136 58C152 11 195 39 185 85C174 131 124 106 136 58Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M142 58C155 26 186 40 179 81C168 117 132 98 142 58Z" fill="#3459a2" stroke="#201a26" stroke-width="3" />
      <path d="M146 51Q173 27 178 60L162 74L171 77L151 94L146 82L155 74L144 67Z" fill="#ac8adb" stroke="#201a26" stroke-width="2" />
      <g transform="translate(161 59) rotate(-12)">
        <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
        <circle cx="-2" cy="0" r="5" fill="#201a26" />
        <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
      </g>
      <path fill="#c72436" d="M150 80L165 79L159 85Z" />
      <circle cx="32" cy="62" r="18" fill="#201a26" />
      <circle cx="32" cy="62" r="16" fill="#fff8e5" />
      <g transform="translate(32 62) scale(.84)">
        <path fill="#201a26" d="M0 -15C-4 -10 -14 -4 -14 2C-14 10 -6 12 -2 7L-6 14H6L2 7C6 12 14 10 14 2C14 -4 4 -10 0 -15" />
      </g>
    `,
  },
  13: {
    clubs: `
      <path d="M20 140V93Q47 34 103 64Q139 41 183 86V140Z" fill="#277a71" stroke="#201a26" stroke-width="3" />
      <path d="M22 140Q37 87 90 108L169 95L183 140Z" fill="#f37c39" stroke="#201a26" stroke-width="3" />
      <path d="M58 140L39 99L69 107L67 85L137 86L156 95L139 110L165 109L143 140Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M55 112L73 137M148 116L132 139M68 114L80 136M139 116L126 136" fill="none" stroke="#201a26" stroke-width="2" />
      <g transform="rotate(4 102 76)">
        <path d="M49 96Q34 82 61 69Q42 36 107 32Q169 32 145 72Q175 96 141 110L82 102Z" fill="#542b35" stroke="#201a26" stroke-width="3" />
        <path d="M65 41L130 36L137 82L110 123L71 91Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M101 39L131 38L136 81L106 122L101 82L85 80L103 58Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
        <g transform="translate(81 62) rotate(13)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="0" cy="0" r="5" fill="#201a26" />
          <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(118 60) rotate(-14)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="0" cy="0" r="5" fill="#201a26" />
          <circle cx="-1" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M68 50L94 57M104 53L130 45" fill="none" stroke="#201a26" stroke-width="5" />
        <path d="M99 59L85 80L108 81" fill="#ffa89b" stroke="#201a26" stroke-width="2.5" />
        <path d="M69 84Q100 113 136 77Q137 112 104 133L89 121Q70 112 69 84Z" fill="#2f407d" stroke="#201a26" stroke-width="3" />
        <path d="M98 84C77 73 61 111 52 72Q44 121 100 94Q155 112 147 68Q142 96 120 83Q107 77 98 84Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
        <path d="M58 91Q65 103 88 89M111 88Q134 97 142 85" fill="none" stroke="#ffdfac" stroke-width="1.9" />
        <path d="M86 100Q101 94 115 99L99 107Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M87 108L99 121M104 110L106 121M121 104L113 117" fill="none" stroke="#fff8e5" stroke-width="2" />
      </g>
      <path d="M50 50L67 32L73 14L123 23L143 9L140 35L167 43Q107 37 50 50Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M67 32L87 20L106 32L125 22L140 35Z" fill="#f37c39" stroke="#201a26" stroke-width="3" />
      <path d="M127 39Q145 4 189 16Q175 16 169 30Q156 23 127 39Z" fill="#ffa89b" stroke="#201a26" stroke-width="3" />
      <path d="M127 39L173 17" fill="none" stroke="#201a26" stroke-width="2" />
      <path d="M32 122L27 61L37 41L46 63L42 121Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M37 45V118M19 117Q35 105 53 116" fill="none" stroke="#201a26" stroke-width="3" />
      <circle cx="37" cy="124" r="10" fill="#201a26" />
      <circle cx="37" cy="124" r="8" fill="#ffbe29" />
      <circle cx="165" cy="77" r="18" fill="#201a26" />
      <circle cx="165" cy="77" r="16" fill="#fff8e5" />
      <g transform="translate(165 77) scale(.84)">
        <path fill="#201a26" d="M-5 -3A8 8 0 1 1 5 -3A7.5 7.5 0 1 1 2 7L6 14H-6L-2 7A7.5 7.5 0 1 1 -5 -3" />
      </g>
    `,
    diamonds: `
      <path d="M20 140V93Q47 34 103 64Q139 41 183 86V140Z" fill="#b62d46" stroke="#201a26" stroke-width="3" />
      <path d="M22 140Q37 87 90 108L169 95L183 140Z" fill="#555cb1" stroke="#201a26" stroke-width="3" />
      <path d="M58 140L39 99L69 107L67 85L137 86L156 95L139 110L165 109L143 140Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M55 112L73 137M148 116L132 139M68 114L80 136M139 116L126 136" fill="none" stroke="#201a26" stroke-width="2" />
      <g transform="rotate(-3 102 76)">
        <path d="M49 96Q34 82 61 69Q42 36 107 32Q169 32 145 72Q175 96 141 110L82 102Z" fill="#542b35" stroke="#201a26" stroke-width="3" />
        <path d="M65 41L130 36L137 82L110 123L71 91Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M101 39L131 38L136 81L106 122L101 82L85 80L103 58Z" fill="#f38880" stroke="#201a26" stroke-width="3" />
        <g transform="translate(81 62) rotate(13)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="1" cy="0" r="5" fill="#201a26" />
          <circle cx="0" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(118 60) rotate(-14)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="1" cy="0" r="5" fill="#201a26" />
          <circle cx="0" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M68 50L94 57M104 53L130 45" fill="none" stroke="#201a26" stroke-width="5" />
        <path d="M99 59L85 80L108 81" fill="#ffa89b" stroke="#201a26" stroke-width="2.5" />
        <path d="M69 84Q100 113 136 77Q137 112 104 133L89 121Q70 112 69 84Z" fill="#f7813c" stroke="#201a26" stroke-width="3" />
        <path d="M98 84C77 73 61 111 52 72Q44 121 100 94Q155 112 147 68Q142 96 120 83Q107 77 98 84Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
        <path d="M58 91Q65 103 88 89M111 88Q134 97 142 85" fill="none" stroke="#ffdfac" stroke-width="1.9" />
        <path d="M86 100Q101 94 115 99L99 107Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M87 108L99 121M104 110L106 121M121 104L113 117" fill="none" stroke="#fff8e5" stroke-width="2" />
      </g>
      <path d="M50 50L67 32L73 14L123 23L143 9L140 35L167 43Q107 37 50 50Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M67 32L87 20L106 32L125 22L140 35Z" fill="#555cb1" stroke="#201a26" stroke-width="3" />
      <path d="M127 39Q145 4 189 16Q175 16 169 30Q156 23 127 39Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
      <path d="M127 39L173 17" fill="none" stroke="#201a26" stroke-width="2" />
      <path d="M32 122L27 61L37 41L46 63L42 121Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M37 45V118M19 117Q35 105 53 116" fill="none" stroke="#201a26" stroke-width="3" />
      <circle cx="37" cy="124" r="10" fill="#201a26" />
      <circle cx="37" cy="124" r="8" fill="#ffbe29" />
      <circle cx="165" cy="77" r="18" fill="#201a26" />
      <circle cx="165" cy="77" r="16" fill="#fff8e5" />
      <g transform="translate(165 77) scale(.84)">
        <path fill="#c72436" d="M0 -16L12 0L0 16L-12 0Z" />
      </g>
    `,
    hearts: `
      <path d="M20 140V93Q47 34 103 64Q139 41 183 86V140Z" fill="#e54239" stroke="#201a26" stroke-width="3" />
      <path d="M22 140Q37 87 90 108L169 95L183 140Z" fill="#3d9585" stroke="#201a26" stroke-width="3" />
      <path d="M58 140L39 99L69 107L67 85L137 86L156 95L139 110L165 109L143 140Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M55 112L73 137M148 116L132 139M68 114L80 136M139 116L126 136" fill="none" stroke="#201a26" stroke-width="2" />
      <g transform="rotate(3 102 76)">
        <path d="M49 96Q34 82 61 69Q42 36 107 32Q169 32 145 72Q175 96 141 110L82 102Z" fill="#542b35" stroke="#201a26" stroke-width="3" />
        <path d="M65 41L130 36L137 82L110 123L71 91Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M101 39L131 38L136 81L106 122L101 82L85 80L103 58Z" fill="#bb8dce" stroke="#201a26" stroke-width="3" />
        <g transform="translate(81 62) rotate(13)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-1" cy="0" r="5" fill="#201a26" />
          <circle cx="-2" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(118 60) rotate(-14)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-1" cy="0" r="5" fill="#201a26" />
          <circle cx="-2" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M68 50L94 57M104 53L130 45" fill="none" stroke="#201a26" stroke-width="5" />
        <path d="M99 59L85 80L108 81" fill="#ffa89b" stroke="#201a26" stroke-width="2.5" />
        <path d="M69 84Q100 113 136 77Q137 112 104 133L89 121Q70 112 69 84Z" fill="#6c3540" stroke="#201a26" stroke-width="3" />
        <path d="M98 84C77 73 61 111 52 72Q44 121 100 94Q155 112 147 68Q142 96 120 83Q107 77 98 84Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
        <path d="M58 91Q65 103 88 89M111 88Q134 97 142 85" fill="none" stroke="#ffdfac" stroke-width="1.9" />
        <path d="M86 100Q101 94 115 99L99 107Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M87 108L99 121M104 110L106 121M121 104L113 117" fill="none" stroke="#fff8e5" stroke-width="2" />
      </g>
      <path d="M50 50L67 32L73 14L123 23L143 9L140 35L167 43Q107 37 50 50Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M67 32L87 20L106 32L125 22L140 35Z" fill="#3d9585" stroke="#201a26" stroke-width="3" />
      <path d="M127 39Q145 4 189 16Q175 16 169 30Q156 23 127 39Z" fill="#83cbb5" stroke="#201a26" stroke-width="3" />
      <path d="M127 39L173 17" fill="none" stroke="#201a26" stroke-width="2" />
      <path d="M32 122L27 61L37 41L46 63L42 121Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M37 45V118M19 117Q35 105 53 116" fill="none" stroke="#201a26" stroke-width="3" />
      <circle cx="37" cy="124" r="10" fill="#201a26" />
      <circle cx="37" cy="124" r="8" fill="#ffbe29" />
      <circle cx="165" cy="77" r="18" fill="#201a26" />
      <circle cx="165" cy="77" r="16" fill="#fff8e5" />
      <g transform="translate(165 77) scale(.84)">
        <path fill="#c72436" d="M0 14C-2 11 -14 3 -14 -5C-14 -14 -4 -16 0 -9C4 -16 14 -14 14 -5C14 3 2 11 0 14" />
      </g>
    `,
    spades: `
      <path d="M20 140V93Q47 34 103 64Q139 41 183 86V140Z" fill="#3459a2" stroke="#201a26" stroke-width="3" />
      <path d="M22 140Q37 87 90 108L169 95L183 140Z" fill="#e24934" stroke="#201a26" stroke-width="3" />
      <path d="M58 140L39 99L69 107L67 85L137 86L156 95L139 110L165 109L143 140Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M55 112L73 137M148 116L132 139M68 114L80 136M139 116L126 136" fill="none" stroke="#201a26" stroke-width="2" />
      <g transform="rotate(-4 102 76)">
        <path d="M49 96Q34 82 61 69Q42 36 107 32Q169 32 145 72Q175 96 141 110L82 102Z" fill="#542b35" stroke="#201a26" stroke-width="3" />
        <path d="M65 41L130 36L137 82L110 123L71 91Z" fill="#ffdfac" stroke="#201a26" stroke-width="3" />
        <path d="M101 39L131 38L136 81L106 122L101 82L85 80L103 58Z" fill="#ac8adb" stroke="#201a26" stroke-width="3" />
        <g transform="translate(81 62) rotate(13)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-2" cy="0" r="5" fill="#201a26" />
          <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <g transform="translate(118 60) rotate(-14)">
          <path d="M-14 0Q-2 -13 14 0Q0 14 -14 0Z" fill="#fff8e5" stroke="#201a26" stroke-width="2.3" />
          <circle cx="-2" cy="0" r="5" fill="#201a26" />
          <circle cx="-3" cy="-2" r="1.4" fill="#fff8e5" />
        </g>
        <path d="M68 50L94 57M104 53L130 45" fill="none" stroke="#201a26" stroke-width="5" />
        <path d="M99 59L85 80L108 81" fill="#ffa89b" stroke="#201a26" stroke-width="2.5" />
        <path d="M69 84Q100 113 136 77Q137 112 104 133L89 121Q70 112 69 84Z" fill="#6c3540" stroke="#201a26" stroke-width="3" />
        <path d="M98 84C77 73 61 111 52 72Q44 121 100 94Q155 112 147 68Q142 96 120 83Q107 77 98 84Z" fill="#201a26" stroke="#201a26" stroke-width="3" />
        <path d="M58 91Q65 103 88 89M111 88Q134 97 142 85" fill="none" stroke="#ffdfac" stroke-width="1.9" />
        <path d="M86 100Q101 94 115 99L99 107Z" fill="#c72436" stroke="#201a26" stroke-width="2" />
        <path d="M87 108L99 121M104 110L106 121M121 104L113 117" fill="none" stroke="#fff8e5" stroke-width="2" />
      </g>
      <path d="M50 50L67 32L73 14L123 23L143 9L140 35L167 43Q107 37 50 50Z" fill="#ffbe29" stroke="#201a26" stroke-width="3" />
      <path d="M67 32L87 20L106 32L125 22L140 35Z" fill="#e24934" stroke="#201a26" stroke-width="3" />
      <path d="M127 39Q145 4 189 16Q175 16 169 30Q156 23 127 39Z" fill="#ffa89b" stroke="#201a26" stroke-width="3" />
      <path d="M127 39L173 17" fill="none" stroke="#201a26" stroke-width="2" />
      <path d="M32 122L27 61L37 41L46 63L42 121Z" fill="#fff8e5" stroke="#201a26" stroke-width="3" />
      <path d="M37 45V118M19 117Q35 105 53 116" fill="none" stroke="#201a26" stroke-width="3" />
      <circle cx="37" cy="124" r="10" fill="#201a26" />
      <circle cx="37" cy="124" r="8" fill="#ffbe29" />
      <circle cx="165" cy="77" r="18" fill="#201a26" />
      <circle cx="165" cy="77" r="16" fill="#fff8e5" />
      <g transform="translate(165 77) scale(.84)">
        <path fill="#201a26" d="M0 -15C-4 -10 -14 -4 -14 2C-14 10 -6 12 -2 7L-6 14H6L2 7C6 12 14 10 14 2C14 -4 4 -10 0 -15" />
      </g>
    `,
  },
};
