# Schattenlicht

[English](README.en.md)

Web-App, die Leuchtkästen für den 3D-Druck erzeugt: Der Rand des Kastens ist an jeder Stelle genau so hoch, dass sein Schatten eine frei gewählte Form an die Wand wirft. Alles läuft im Browser, es werden keine Dateien hochgeladen.

**[App öffnen](https://lichtbaendiger.github.io/Shaddowlight/)**

![Leuchtkasten in Form einer Lotusblüte wirft den Schatten eines meditierenden Buddhas](img/vorschau-lotus.jpg)

## Hinweis beim Veröffentlichen

Wer mit dieser App erzeugte Dateien veröffentlicht, muss dabei folgenden Hinweis angeben:

> Generiert mit dem Lichtbändiger Shaddowlight

## Bedienung

1. **Leuchtkasten**: Beispielform wählen oder SVG, PNG, JPG importieren. Es wird nur die Außenform übernommen, Löcher werden gefüllt. Bei importierten Dateien lassen sich Schwellwert und Glättung nachstellen.
2. **Schatten an der Wand**: ebenso. „Schatten passend einsetzen“ sucht die kleinste Größe und Lage, bei der der Schatten den Kasten überall weit genug überragt.
3. **Lichtquelle**: Position, Höhe über der Wand und Durchmesser einstellen. In der Ansicht „Anordnung“ verschiebt Ziehen auf der Lichtquelle das Licht und Ziehen an jeder anderen Stelle den Schatten. Gezoomt wird mit zwei Fingern, dem Mausrad oder den Tasten; je weiter hineingezoomt, desto feiner die Schritte (bis 0,1 mm). „Alles“ zeigt wieder die ganze Anordnung.
4. **STL herunterladen**: Einheit mm, die Rückseite liegt auf dem Druckbett.

### Sprache

Deutschsprachige Browser zeigen Deutsch, alle anderen Englisch. Umschalten geht oben im Bedienfeld, die Wahl wird gemerkt. Die Texte stehen in `js/i18n.js`; `npm test` meldet fehlende Übersetzungen.

### Randart

- **Nur Höhenverlauf**: geschlossener Rand mit wechselnder Höhe. Liegt zwischen Licht und äußerer Schattenkante eine Lücke, etwa unter einem ausgestreckten Arm, wird sie gefüllt.
- **Mit Durchbrüchen**: Öffnungen im Rand bilden auch diese Lücken nach. Dabei entstehen Überhänge. Teile ohne Verbindung zum Rand werden weggelassen und gemeldet.

## Berechnung

Die Lichtquelle sitzt in der Höhe `h` über der Wand. Für einen Randpunkt im Abstand `d` vom Licht, dessen Schattenkante in derselben Richtung im Abstand `D` liegen soll, gilt:

```
Randhöhe t = h · (1 − d / D)
```

Im Programm wird dazu der hohe Rand mit dem Kegel aus Lichtpunkt und Schattenform geschnitten. Die Oberkante ist dadurch über die ganze Wandstärke entlang der Lichtstrahlen abgeschrägt.

- Die Schattenform muss den Kasten in jeder Richtung überragen, sonst ist der Rand dort rot markiert.
- Eine Lichtquelle mit Durchmesser `q` erzeugt eine weiche Kante von etwa `q · (D / d − 1)`. Die berechnete Kontur liegt in der Mitte des Verlaufs.
- **Formtreue** vergleicht den Schatten des fertigen Körpers mit der Vorgabe (gemeinsame Fläche geteilt durch Gesamtfläche, für eine punktförmige Lichtquelle).
- Die Simulation nimmt eine gleichmäßig strahlende Scheibe parallel zur Wand an. LED-Halter und Kabelbohrung werfen darin keinen Schatten. Die LED muss seitlich und in Richtung Wand abstrahlen; stark nach vorn gerichtete LEDs beleuchten die Wand kaum.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `js/trace.js` | Konturerkennung aus SVG, PNG, JPG |
| `js/geometry.js` | Randhöhe, Druckkörper, Einpassen, STL |
| `js/viewer3d.js` | 3D-Simulation mit berechnetem Schatten |
| `js/view2d.js`, `js/profileview.js` | Anordnung und Höhenverlauf |
| `js/presets.js` | Beispielformen |
| `js/i18n.js` | Deutsche und englische Texte |
| `js/main.js` | Bedienfeld und Ablauf |
| `tests/` | `npm test`: Strahlprüfung des Netzes, Wasserdichtheit, Übersetzungen |

## Entwicklung

Lokal starten: `npm start` (braucht Python 3), dann <http://localhost:8000> öffnen. Direktes Öffnen der `index.html` per Doppelklick funktioniert nicht, weil Browser dabei JavaScript-Module sperren. Einen Build-Schritt gibt es nicht.

Die Linkvorschau (Facebook, WhatsApp) steht als `og:`-Angaben in `index.html`, das Bild liegt in `img/vorschau-lotus.jpg`. Zieht die Seite auf eine andere Adresse um, müssen die vollständigen URLs dort angepasst werden.

## Verwendete Bibliotheken

[three.js](https://threejs.org) 0.187 (MIT), [Manifold](https://github.com/elalish/manifold) 4.0 (Apache 2.0), Schrift [Barlow](https://github.com/jpt/barlow) (OFL). Alle liegen im Repository, es wird nichts von fremden Servern geladen.
