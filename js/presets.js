// Mitgelieferte Beispielformen. Sie laufen durch dieselbe Konturerkennung wie importierte Dateien.

const svg = (viewBox, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;

const HEART = svg('0 0 200 180',
  '<path d="M100 178C60 140 4 104 4 54C4 24 27 4 54 4C74 4 91 15 100 33C109 15 126 4 146 4C173 4 196 24 196 54C196 104 140 140 100 178Z"/>');

// Rechte Hälfte der Figur, wird gespiegelt.
const FIGURE_HALF =
  'M0 -308C22 -308 35 -291 36 -268C37 -250 37 -240 43 -226C48 -214 48 -205 46 -198' +
  'C66 -187 96 -180 132 -175L222 -164C232 -168 240 -176 250 -186C256 -192 263 -187 260 -180L256 -172' +
  'C270 -176 286 -182 298 -184C306 -184 306 -176 299 -172C288 -164 274 -152 258 -146C248 -142 238 -142 230 -142' +
  'C238 -104 240 -62 232 -14C206 -30 160 -52 112 -62C104 10 112 120 126 220C134 274 142 310 150 340C106 354 50 358 0 358Z';

// Lotusblüte von der Seite: sieben Blätter und der Blütenboden, überlappend gezeichnet.
const LOTUS_PETALS = [
  'M0.0 6.0C-39.1 -18.6 -37.4 -67.9 0.0 -106.0C37.4 -67.9 39.1 -18.6 0.0 6.0Z',
  'M-3.0 6.0C-47.0 0.8 -67.9 -43.9 -53.8 -93.8C-5.2 -75.8 18.6 -32.7 -3.0 6.0Z',
  'M-5.0 6.0C-44.9 17.1 -82.9 -14.4 -93.3 -63.0C-43.6 -64.6 -3.9 -35.5 -5.0 6.0Z',
  'M-6.0 4.0C-35.7 25.0 -81.5 12.4 -110.8 -22.1C-68.8 -38.9 -22.4 -28.5 -6.0 4.0Z',
  'M3.0 6.0C-18.6 -32.7 5.2 -75.8 53.8 -93.8C67.9 -43.9 47.0 0.8 3.0 6.0Z',
  'M5.0 6.0C3.9 -35.5 43.6 -64.6 93.3 -63.0C82.9 -14.4 44.9 17.1 5.0 6.0Z',
  'M6.0 4.0C22.4 -28.5 68.8 -38.9 110.8 -22.1C81.5 12.4 35.7 25.0 6.0 4.0Z',
  'M-40 -14C-34 12 -18 20 0 20C18 20 34 12 40 -14Z',
];

// Rechte Hälfte des Buddhas, wird gespiegelt.
const BUDDHA_HALF =
  'M0 -262C11 -262 19 -254 20 -243C21 -237 22 -234 26 -229C37 -220 42 -206 42 -190C42 -184 42 -180 43 -175C46 -166 46 -154 42 -146C40 -142 36 -142 34 -146C31 -138 27 -133 22 -129C21 -122 22 -116 27 -112C44 -104 70 -100 88 -92C108 -83 116 -66 120 -46C125 -20 136 4 139 24C140 34 136 43 130 50C152 52 178 62 198 78C214 90 222 104 216 116C210 127 192 131 168 131C130 131 110 128 84 134C58 140 28 140 0 140Z';

export const BOX_PRESETS = {
  lotus: {
    label: 'Lotusblüte',
    svg: svg('-118 -112 236 138', LOTUS_PETALS.map((d) => `<path d="${d}"/>`).join('')),
    width: 140,
  },
  kreuz: {
    label: 'Kreuz',
    svg: svg('0 0 130 186', '<path d="M47 0H83V47H130V83H83V186H47V83H0V47H47Z"/>'),
    width: 130,
  },
  kreis: { label: 'Kreis', svg: svg('0 0 200 200', '<circle cx="100" cy="100" r="98"/>'), width: 110 },
  quadrat: { label: 'Quadrat', svg: svg('0 0 200 200', '<rect x="2" y="2" width="196" height="196" rx="26"/>'), width: 100 },
  herz: { label: 'Herz', svg: HEART, width: 120 },
  sechseck: { label: 'Sechseck', svg: svg('0 0 200 174', '<path d="M50 1H150L199 87L150 173H50L1 87Z"/>'), width: 120 },
};

export const SHADOW_PRESETS = {
  buddha: {
    label: 'Meditierender Buddha',
    svg: svg('-228 -270 456 418',
      `<path d="${BUDDHA_HALF}"/><path transform="scale(-1 1)" d="${BUDDHA_HALF}"/>`),
    width: 281,
  },
  figur: {
    label: 'Segnende Figur',
    svg: svg('-312 -312 624 680',
      `<path d="${FIGURE_HALF}"/><path transform="scale(-1 1)" d="${FIGURE_HALF}"/>`),
    width: 440,
  },
  herz: { label: 'Herz', svg: HEART, width: 360 },
  stern: {
    label: 'Stern',
    svg: svg('0 0 200 192',
      '<path d="M100 2L129 66L198 74L147 121L161 190L100 155L39 190L53 121L2 74L71 66Z"/>'),
    width: 420,
  },
  baum: {
    label: 'Tanne',
    svg: svg('0 0 200 260',
      '<path d="M100 2L146 70H126L166 130H142L190 206H118V256H82V206H10L58 130H34L74 70H54Z"/>'),
    width: 360,
  },
  katze: {
    label: 'Katze',
    svg: svg('0 0 220 260',
      '<path d="M62 8L88 36C98 33 112 33 122 36L148 8C154 26 156 42 154 58C158 78 152 96 140 108C166 130 178 166 176 204' +
      'C190 196 194 180 190 160C186 138 196 122 208 126C218 130 214 142 208 150C212 190 208 236 168 250C130 258 76 258 40 250' +
      'C28 214 38 138 70 108C58 96 52 78 56 58C54 42 56 26 62 8Z"/>'),
    width: 360,
  },
};
