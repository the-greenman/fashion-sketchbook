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

There are four places, on two tables, and one extra sheet. The woven label on the sheet is the next step from where you are. The piles of sheets at the near edge take you anywhere: tap a sheet and you are there.

| Place | Table | What you do |
|---|---|---|
| **Sketch** | Wood | A whole outfit on paper, with the pen, the crayon and the eraser. **Paper** gives a new sheet. |
| **Tracing** | Wood | Press **Trace a garment** and tap one. Tap another to change, or scribble over just the part you mean. **Trace this …** puts it on a sheet of its own, where its edge is a blue thread held by pins. Two tools change it, and the pen never does: **Pins** moves a pin, **Edge** draws a stretch of it again. Turn the sheet over by its corner for the back. **Try again on a new sheet** as often as you like. |
| **Pattern** | Cutting mat | **Cut the pattern** from any try. The same two tools, **Pins** and **Edge**, refine it, and the figure beside it wears the change at once. Choose **Dye**, **Cloth** and **Print**. Cut again from another try and these come along. |
| **Pieces** | Cutting mat | The sheet after the pattern, to skip or not: what it is cut into, laid flat by name. Tap a piece to give it a dye, cloth or print of its own. |
| **Figure** | Cutting mat | The outfit worn. Drag the figure to turn it, press **Walk**, set what goes over what, take a garment off. Tap a garment to go to its pattern. |

- Making never changes a sketch, and nothing goes back from a pattern to a sketch.
- **In and out**, the drawer under the slips: add a photo of a notebook page (tap the garments, stand the blue figure under the drawing, lift them onto a new sheet), save a picture, save a 3D model (GLB).
- **Assistant**, the drawer below it: open the door and an assistant (an MCP client) can read the notebook and do the changes it is asked to, by the same steps as you. It needs the address and the code the drawer shows. Shut the door and it is out. Its tools are listed in [docs/assistant-tools.json](docs/assistant-tools.json).
- Dresses, tops, skirts and trousers have patterns so far. Cloth drawn down a hanging arm is cut as a sleeve; a pattern can also be told it has sleeves or none (**More**, on its slip).

Keys: P pen, C crayon, E eraser, M pins, R edge, T tracing paper, Ctrl/Cmd+Z undo.

## Credits

Body from MakeHuman (CC0), as packaged in MPFB. Movement from Quaternius' Universal Animation Library (CC0). `npm run body` rebuilds `public/body.glb` from both. The bodice and sleeve pattern is FreeSewing's Bella (MIT). Physics: Jolt. 3D: three.js. Icons: Lucide. Type: Outfit (OFL).

MIT licensed.
