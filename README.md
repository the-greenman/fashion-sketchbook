# Fashion sketchbook

A sketchbook for clothes that comes to life. Draw a garment on a figure, or photograph one from a paper notebook. Turn the figure and draw on the cloth from any side. Then let the model walk off the page.

It runs in a browser, on a tablet with a pen or on a computer. Nothing is sent anywhere: drawings stay in the browser.

**State:** a prototype on code meant to last. The limits are in [docs/architecture.md](docs/architecture.md#known-limits), and what may come next is in [docs/plan.md](docs/plan.md).

## Run it

```bash
npm install
npm run dev      # the sketchbook; /styleguide.html is the style guide
npm test         # core, physics and layer checks
npm run check    # types
npm run build    # static files in dist/, ready for any static host
```

## Use it

- **Pick, Draw, Paint**, at the head of the tools, say what the pen is for. **Pick** chooses a garment. **Draw** works on paper: any closed line becomes a garment, and more lines add to it. A line with a gap shows its ends, and **Close it** joins them. **Paint** works on the cloth of a garment that is there, and never changes its shape.
- **Pen** makes a thin line that swells as you press. **Crayon** lays broad, grainy colour. Take one up and its slip opens on the right, with its mark, its size and its colours. A garment’s own colour is its **Dye**: choose the garment with Pick.
- **Fetch one from the page**, under the colours, is the eyedropper: tap a garment to pick up its colour and its cloth. Draw on from its edge and the new part joins it.
- **Pose** (the small figure, beside the shirt): stand straight, a hand on the hip, both hands on the hips, or legs apart. What is worn is drawn again to match, and the cloth moves with it. A photo brings the pose of its own figure.
- **Fit to figure** (on the garment's card): when a drawing does not follow the pose, drag the dots until the blue figure stands under your drawing, and say whether it has sleeves.
- **Cut something off** with the scissors, then drag it off the page or press Throw it away. Undo and Put back together both bring it back. A whole garment dragged off the page goes to the wardrobe.
- **Turn**: the drawing is sewn round the body, and the figure turns while the page keeps still. The pen draws on the cloth; empty space turns the figure. Go back to **Page** and the page keeps that angle, so you can draw a new garment from the side or the back.
- **Walk**: the model leaves the page. **Wind**, off to begin with, sets how much of the walk the cloth feels.
- **Wardrobe** (the shirt): every garment you have drawn, by kind. Tap to put one on, tap again to take it off. A new skirt replaces the old one, unless you press **Wear over what is on**. Dye it or change its cloth below. Old pages are on the last shelf.
- **Separate**, on a chosen piece: say what each part is (top, skirt, shoes, not clothes) and scribble on it. The colour spreads to where the part ends, then each part becomes its own piece. **Scissors** do the same along one line. A cut piece shows what it came from, and **Put back together** takes the cut back.
- **Camera button**: choose a photo of a notebook page, tap the garments, line up the figure, lift them off.
- On a chosen piece, **Colour**, **Cloth** and **Print** are three separate choices. A new drawing starts as one plain cloth in its main colour. **Sketch over it** sets how much of the pencil shows on the cloth.
- **Pattern** shows the pieces a dress, top or skirt is cut from, and sets how full it is. Sleeves have no pattern yet.

Keys: D Draw or Paint, H Pick, P pen, C crayon, E eraser, X scissors, I eyedropper, Ctrl/Cmd+Z undo.

## Credits

Body from MakeHuman (CC0), as packaged in MPFB. Movement from Quaternius' Universal Animation Library (CC0). `npm run body` rebuilds `public/body.glb` from both. The bodice pattern is FreeSewing's Bella (MIT). Physics: Jolt. 3D: three.js. Icons: Lucide. Type: Outfit (OFL). The sample drawings were made with this app.

MIT licensed.
