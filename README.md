# Fashion sketchbook

A sketchbook for clothes that comes to life. Sketch an outfit on a figure, or photograph one from a paper notebook. Trace one garment out, cut its pattern, and the figure wears it, turns and walks.

It runs in a browser, on a tablet with a pen or on a computer. Nothing is sent anywhere: the notebook is kept in your browser.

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

There are four places, on two tables. The piles of sheets at the near edge are the way between them: tap a sheet and you are there.

| Place | Table | What you do |
|---|---|---|
| **Sketch** | Wood | A whole outfit on paper, with the pen, the crayon and the eraser. **Paper** gives a new sheet. |
| **Tracing** | Wood | Lay **Tracing paper** over the sketch and tap a garment, or scribble over it. Its edge is a blue thread held by pins. Two tools change it, and the pen never does: **Pins** moves a pin, **Edge** draws a stretch of it again. Turn the sheet over by its corner for the back. **Try again on a new sheet** as often as you like. |
| **Pattern** | Cutting mat | **Cut the pattern** from any try. The same two tools, **Pins** and **Edge**, refine it, and the figure beside it wears the change at once. Choose **Dye**, **Cloth** and **Print**. Cut again from another try and these come along. |
| **Figure** | Cutting mat | The outfit worn. Drag the figure to turn it, press **Walk**, set what goes over what, take a garment off. Tap a garment to go to its pattern. |

- Making never changes a sketch, and nothing goes back from a pattern to a sketch.
- **In and out**, the drawer under the slips: add a photo of a notebook page (tap the garments, stand the blue figure under the drawing, lift them onto a new sheet), save a picture, save a 3D model (GLB).
- Dresses, tops and skirts without sleeves have patterns so far.

Keys: P pen, C crayon, E eraser, M pins, R edge, T tracing paper, Ctrl/Cmd+Z undo.

## Credits

Body from MakeHuman (CC0), as packaged in MPFB. Movement from Quaternius' Universal Animation Library (CC0). `npm run body` rebuilds `public/body.glb` from both. The bodice pattern is FreeSewing's Bella (MIT). Physics: Jolt. 3D: three.js. Icons: Lucide. Type: Outfit (OFL).

MIT licensed.
