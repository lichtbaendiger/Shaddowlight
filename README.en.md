# Schattenlicht

[Deutsch](README.md)

A web app that creates light boxes for 3D printing: at every point, the rim of the box is exactly as high as it needs to be for its shadow to form a shape of your choice on the wall. Everything runs in the browser, no files are uploaded.

**[Open the app](https://lichtbaendiger.github.io/Shaddowlight/)**

![Light box in the shape of a lotus flower casting the shadow of a meditating Buddha](img/vorschau-lotus.jpg)

## Credit when publishing

Anyone who publishes files generated with this app must include the following notice:

> Generated with Lichtbändiger Shaddowlight

## How to use it

1. **Light box**: choose a sample shape or import an SVG, PNG or JPG. Only the outer shape is used, holes are filled. For imported files you can adjust threshold and smoothing.
2. **Shadow on the wall**: works the same way. "Fit shadow to box" finds the smallest size and position at which the shadow extends far enough beyond the box on all sides.
3. **Light source**: set position, height off the wall and diameter. In the "Layout" view, dragging the light source moves the light, and dragging anywhere else moves the shadow. Zoom with two fingers, the mouse wheel or the buttons; the further you zoom in, the finer the steps (down to 0.1 mm). "Fit" shows the whole layout again.
4. **Download STL**: units are mm, the back of the box lies on the print bed.

### Language

Browsers set to German show German, all others show English. You can switch at the top of the control panel, and your choice is remembered. The texts are in `js/i18n.js`; `npm test` reports missing translations.

### Rim type

- **Height only**: a closed rim of varying height. If there is a gap between the light and the outer shadow edge, for example below an outstretched arm, it is filled.
- **With openings**: openings in the rim reproduce these gaps as well. This creates overhangs. Parts with no connection to the rim are left out, and the app tells you so.

## The calculation

The light source sits at height `h` off the wall. For a point on the rim at distance `d` from the light, whose shadow edge should fall at distance `D` in the same direction:

```
rim height t = h · (1 − d / D)
```

To build this, the app intersects a tall rim with the cone formed by the light point and the shadow shape. As a result, the top edge is bevelled along the light rays across the full wall thickness.

- The shadow shape must extend beyond the box in every direction, otherwise the rim is marked red there.
- A light source of diameter `q` produces a soft edge of roughly `q · (D / d − 1)`. The calculated outline lies in the middle of the gradient.
- **Accuracy** compares the shadow of the finished body with the target (shared area divided by total area, for a point light source).
- The simulation assumes an evenly radiating disc parallel to the wall. The LED post and cable hole cast no shadow in it. The LED must emit light sideways and towards the wall; LEDs aimed strongly forwards hardly light the wall at all.

## Structure

| File | Purpose |
| --- | --- |
| `js/trace.js` | Outline detection from SVG, PNG, JPG |
| `js/geometry.js` | Rim height, printable body, fitting, STL |
| `js/viewer3d.js` | 3D simulation with calculated shadow |
| `js/view2d.js`, `js/profileview.js` | Layout and height profile |
| `js/presets.js` | Sample shapes |
| `js/i18n.js` | German and English texts |
| `js/main.js` | Control panel and program flow |
| `tests/` | `npm test`: ray check of the mesh, watertightness, translations |

## Development

Run locally: `npm start` (needs Python 3), then open <http://localhost:8000>. Double-clicking `index.html` does not work, because browsers block JavaScript modules in that case. There is no build step.

The link preview (Facebook, WhatsApp) is defined by the `og:` tags in `index.html`, and the image is `img/vorschau-lotus.jpg`. If the site moves to another address, the full URLs there need to be updated.

## Libraries used

[three.js](https://threejs.org) 0.187 (MIT), [Manifold](https://github.com/elalish/manifold) 4.0 (Apache 2.0), [Barlow](https://github.com/jpt/barlow) typeface (OFL). All of them are included in the repository, nothing is loaded from third-party servers.
