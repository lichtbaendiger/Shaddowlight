// Deutsche Texte sind zugleich die Schlüssel. Deutschsprachige Browser sehen Deutsch, alle anderen Englisch.
// Platzhalter stehen in geschweiften Klammern: t('{n} Teile', { n: 3 })
const EN = {
  // Seite
  'Schattenlicht: Leuchtkästen mit Wunschschatten': 'Schattenlicht: light boxes that cast any shadow',
  'Leuchtkästen entwerfen, die einen Schatten in Wunschform an die Wand werfen, und als STL für den 3D-Druck herunterladen.':
    'Design light boxes that cast a shadow of your choice onto the wall, and download them as STL for 3D printing.',
  'Ansicht': 'View',
  'Simulation': 'Simulation',
  'Anordnung': 'Layout',
  'Frontal': 'Front',
  'Schräg': 'Angled',
  'Nah': 'Close-up',
  'Verkleinern': 'Zoom out',
  'Vergrößern': 'Zoom in',
  'Alles': 'Fit',
  'Wird geladen …': 'Loading …',
  'Höhenverlauf des Rands': 'Rim height profile',
  'Zurücksetzen': 'Reset',
  'STL herunterladen': 'Download STL',
  'Ziehen verschiebt, zwei Finger zoomen': 'Drag to move, pinch to zoom',
  'Ziehen verschiebt, Mausrad zoomt': 'Drag to move, scroll to zoom',
  'Licht: X {x} mm, Y {y} mm': 'Light: X {x} mm, Y {y} mm',
  'Schatten: X {x} mm, Y {y} mm': 'Shadow: X {x} mm, Y {y} mm',
  'Maßstäbliche Ansicht von Leuchtkasten, Schatten und Lichtquelle': 'True-to-scale view of light box, shadow and light source',
  'Alle Einstellungen und importierten Formen verwerfen?': 'Discard all settings and imported shapes?',
  'Dieser Browser stellt kein WebGL bereit. Anordnung und STL-Ausgabe funktionieren trotzdem.':
    'This browser does not provide WebGL. Layout and STL export still work.',
  'Start fehlgeschlagen: {e}': 'Could not start: {e}',

  // Bedienfeld
  'Leuchtkasten': 'Light box',
  'Breite': 'Width',
  'Höhe': 'Height',
  'Wandstärke': 'Wall thickness',
  'Bodenstärke': 'Base thickness',
  'Mindestrand': 'Minimum rim',
  'Wandabstand': 'Gap to wall',
  'Schatten an der Wand': 'Shadow on the wall',
  'Versatz X': 'Offset X',
  'Versatz Y': 'Offset Y',
  'Schatten passend einsetzen': 'Fit shadow to box',
  'Randart': 'Rim type',
  'Nur Höhenverlauf': 'Height only',
  'Mit Durchbrüchen': 'With openings',
  'Geschlossener Rand, druckt ohne Stützen. Lücken zwischen Licht und äußerer Schattenkante werden gefüllt.':
    'Closed rim, prints without supports. Gaps between the light and the outer shadow edge are filled.',
  'Öffnungen im Rand bilden auch Lücken nach, etwa zwischen Arm und Körper. Dabei entstehen Überhänge im Druck.':
    'Openings in the rim also reproduce gaps, such as between arm and body. This creates overhangs in the print.',
  'Lichtquelle': 'Light source',
  'Position X': 'Position X',
  'Position Y': 'Position Y',
  'Höhe über Wand': 'Height off wall',
  'Durchmesser': 'Diameter',
  'Lichtfarbe': 'Light colour',
  'Je kleiner der Durchmesser, desto schärfer die Schattenkante.': 'The smaller the diameter, the sharper the shadow edge.',
  'LED-Halter und Kabel': 'LED holder and cable',
  'Halter unter der Lichtquelle': 'Post below the light source',
  'Licht über Halter': 'Light above post',
  'Bohrung mit Kabelkanal nach unten': 'Hole with cable channel to the bottom',
  'Bohrung': 'Hole',
  'Kanalbreite': 'Channel width',
  'Kanaltiefe': 'Channel depth',
  'Darstellung': 'Appearance',
  'Raumlicht': 'Room light',
  'Helligkeit': 'Brightness',
  'Kastenfarbe': 'Box colour',
  'Wandfarbe': 'Wall colour',
  'Lichtstrahlen zeigen': 'Show light rays',
  'Sollkontur zeigen': 'Show target outline',

  // Formen und Import
  'Lotusblüte': 'Lotus flower',
  'Meditierender Buddha': 'Meditating Buddha',
  'Kreuz': 'Cross',
  'Kreis': 'Circle',
  'Quadrat': 'Square',
  'Herz': 'Heart',
  'Sechseck': 'Hexagon',
  'Segnende Figur': 'Blessing figure',
  'Stern': 'Star',
  'Tanne': 'Fir tree',
  'Katze': 'Cat',
  'SVG, PNG oder JPG importieren': 'Import SVG, PNG or JPG',
  '{name} ersetzen': 'Replace {name}',
  'Importiertes Bild mit erkannter Kontur': 'Imported image with detected outline',
  'Schwellwert': 'Threshold',
  'Glättung': 'Smoothing',
  'Auswahl umkehren': 'Invert selection',
  'Mehrere getrennte Flächen zulassen': 'Allow several separate areas',
  'Am besten klappt es mit einer dunklen Silhouette auf hellem, ruhigem Hintergrund.':
    'A dark silhouette on a plain, light background works best.',
  'Die Datei lässt sich nicht als Bild lesen. Möglich sind SVG, PNG und JPG.': 'This file cannot be read as an image. Use SVG, PNG or JPG.',
  'Die SVG-Datei ist beschädigt oder enthält keine Grafik.': 'The SVG file is damaged or contains no graphic.',
  'Keine Form gefunden. Ändere den Schwellwert oder kehre die Auswahl um.': 'No shape found. Change the threshold or invert the selection.',

  // Ergebnis
  'Maße': 'Size',
  'Material': 'Material',
  'Formtreue': 'Accuracy',
  'Dreiecke': 'Triangles',
  'Randunschärfe': 'Edge blur',
  'ca. {n} mm': 'approx. {n} mm',
  '{t} mm hoch, Schattenkante {d} mm vom Licht': '{t} mm high, shadow edge {d} mm from light',
  '{a} bis {b} mm auf {l} mm Umfang': '{a} to {b} mm along {l} mm perimeter',
  'leuchtkasten': 'lightbox',

  // Hinweise
  'An {n} % des Rands liegt die Schattenkante zu nah am Kasten (rot markiert). Dort bestimmt der Kasten selbst den Schatten.':
    'Along {n} % of the rim the shadow edge is too close to the box (marked red). There the box itself defines the shadow.',
  'Für diese Schattenform gibt es keine passende Lage. Verschiebe die Lichtquelle in den Kasten.':
    'There is no suitable position for this shadow shape. Move the light source inside the box.',
  'Dieser Körper lässt sich nicht berechnen. Ändere die Maße.': 'This body cannot be calculated. Change the dimensions.',
  'Die Lichtquelle muss höher als {n} mm über der Wand sitzen (Boden und Mindestrand liegen darunter).':
    'The light source must sit more than {n} mm off the wall (base and minimum rim are below it).',
  'Die Wandstärke füllt den ganzen Kasten. Verringere sie oder vergrößere den Kasten.':
    'The walls fill the entire box. Reduce the wall thickness or enlarge the box.',
  '1 Teil des Schattens hat keine Verbindung zum Rand und wurde weggelassen.': '1 part of the shadow is not connected to the rim and was left out.',
  '{n} Teile des Schattens haben keine Verbindung zum Rand und wurden weggelassen.': '{n} parts of the shadow are not connected to the rim and were left out.',
  'Die Kabelbohrung ist fast so breit wie der LED-Halter. Lass mindestens 0,8 mm Wand stehen.':
    'The cable hole is almost as wide as the LED post. Leave at least 0.8 mm of wall.',
  'Der Boden ist zu dünn für einen Kabelkanal.': 'The base is too thin for a cable channel.',
  'Die Lichtquelle sitzt außerhalb des Leuchtkastens. Schiebe sie hinein.': 'The light source is outside the light box. Move it inside.',
  'Die Lichtquelle passt nicht zwischen die Wände. Verkleinere oder verschiebe sie.': 'The light source does not fit between the walls. Make it smaller or move it.',
  'Die Lichtquelle liegt außerhalb der Schattenform. Verschiebe Licht oder Schatten.': 'The light source is outside the shadow shape. Move the light or the shadow.',
};

const STORE = 'schattenlicht-sprache';

function initial() {
  try {
    const s = localStorage.getItem(STORE);
    if (s === 'de' || s === 'en') return s;
  } catch { /* kein Speicher, z. B. in den Tests */ }
  const l = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'en';
  return /^de\b/i.test(l) ? 'de' : 'en';
}

let lang = initial();
export const getLang = () => lang;
export function setLang(l) {
  lang = l;
  try { localStorage.setItem(STORE, l); } catch { /* Auswahl gilt dann nur für diesen Besuch */ }
}

export const hasTranslation = (key) => Object.hasOwn(EN, key);

export function t(key, vars = {}) {
  const s = lang === 'en' ? EN[key] ?? key : key;
  return s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
}

export const fmt = (v, d = 1) =>
  v.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Feste Texte der HTML-Seite: data-t übersetzt den Inhalt, data-t-label das aria-label. */
export function translatePage() {
  document.documentElement.lang = lang;
  document.title = t('Schattenlicht: Leuchtkästen mit Wunschschatten');
  document.querySelector('meta[name=description]').content =
    t('Leuchtkästen entwerfen, die einen Schatten in Wunschform an die Wand werfen, und als STL für den 3D-Druck herunterladen.');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t ||= e.textContent);
  for (const e of document.querySelectorAll('[data-t-label]')) e.setAttribute('aria-label', t(e.dataset.tLabel ||= e.getAttribute('aria-label')));
}
