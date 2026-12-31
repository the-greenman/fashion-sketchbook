# Fashion sketchbook

A sketchbook for clothes that comes to life. Sketch an outfit on a figure, or photograph one from a paper notebook. Trace one garment out, cut its pattern, and the figure wears it, turns and walks.

It runs in a browser, on a tablet with a pen or on a computer. Nothing is sent anywhere: the notebook is kept in your browser.

**State:** a prototype on code meant to last. The limits are in [docs/architecture.md](docs/architecture.md#known-limits), and what may come next is in [docs/plan.md](docs/plan.md).

**Where it is going:** a demonstration of SRS, the Semantic Record System, with a notebook as a repository. The notebook can be saved as one `.srs` file that any SRS tool opens; the rest is in the plan, in order.

**To read its files with a tool of your own:** [examples/](examples/README.md) has a saved notebook, a guide to what is in it, and a script that turns it into a sewing pattern as SVG, DXF and PDF.

## Run it

```bash
npm install      # npm run also fetches the SRS engine, a pinned build, into vendor/
npm run dev      # the sketchbook; /styleguide.html is the style guide
npm test         # core, physics and layer checks
npm run check    # types
npm run build    # static files in dist/, ready for any static host
```

## On an iPad's Home Screen

Open the sketchbook in Safari, press Share, then **Add to Home Screen**. It is then an app of its own that opens without the internet, once the drawer **In and out** says so. Its notebooks are not those of the browser: save a notebook there as a file, and open the file in the app.

## Use it

A notebook holds outfits. Open one and there are four places, on two tables, and one extra sheet. The woven label on the sheet is the next step from where you are, and the paper label beside it goes back. The piles of sheets at the near edge take you anywhere in the open outfit: tap a sheet and you are there. The book at their start is the notebook, with every outfit. A sheet that could come next lies in the piles as an empty outline.

| Place | Table | What you do |
|---|---|---|
| **Sketch** | Wood | A page of the sketchbook, with the pen, the crayon and the eraser. The corners at its foot turn to the page before and the next, and after the last there is always a new one. On an empty page, tap how the figure stands. **Paper** gives the outfit one more page. Once something is cut, an outfit opens on the figure instead. |
| **Tracing** | Wood | Press **Trace a garment** and tap one. Tap another to change, or scribble over just the part you mean. **Trace this …** puts it on a sheet of its own, where its edge is a blue thread held by pins. Two tools change it, and the pen never does: **Pins** moves a pin, **Edge** draws a stretch of it again. Turn the sheet over by its corner for the back. **Try again on a new sheet** as often as you like. |
| **Pattern** | Cutting mat | **Cut the pattern** from any try. The same two tools, **Pins** and **Edge**, refine it, and the figure beside it wears the change at once. Choose **Dye**, **Cloth** and **Print**. Cut again from another try and these come along. |
| **Pieces** | Cutting mat | The sheet after the pattern, to skip or not: what it is cut into, laid flat by name. Tap a piece to give it a dye, cloth or print of its own. **Print the pattern** gives a PDF of the pieces at life size, with how to sew them. |
| **Figure** | Cutting mat | The outfit worn. Drag the figure to turn it, press **Walk**, set what goes over what. The **wardrobe** on its slip holds every garment that has a pattern, from any outfit: tap one to put it on or take it off. Tap a garment on the figure to go to its pattern. |

- Making never changes a sketch, and nothing goes back from a pattern to a sketch.
- A garment is one thing: change it and it changes in every outfit that wears it.
- Undo takes back the last change to the sheet in front of you, wherever you have been since.
- On the sheet of pieces, the pen, crayon and eraser paint the cloth, and the figure wears the paint.
- On a pattern, the scissors cut a seam of your own: draw a line from edge to edge, and the pieces it crosses are two, each with its own cloth, dye or print. Tap a seam to take it out.
- Throw away, on the slip of a sketch, a try, a garment or an outfit, puts it in the basket, a drawer. Tap it there and it is back where it was. Undo takes a throw back too.
- **Prints**: choose Print on a garment or a piece. A print can be made your own, with a name and a size, and an assistant can draw a new one, such as waves.
- **Notes**, a fold on the slip of an outfit, a sketch, a garment or a piece: write what you are after, ask a question, or keep what was decided. Tap a pin first and the note is about that pin. An assistant reads them, and answers under them with its name.
- **In and out**, the drawer under the slips: add a photo of a notebook page (the page is found and laid flat, and every drawing on it becomes a page here: say how each figure stands, once for each figure your notebook prints, and go on), save a picture, save a 3D model (GLB), save the whole notebook (`.srs`).
- **Records**, the last drawer: what the sheet in front of you is in SRS, who made it, and what it came from. Tap a name to go on to that record.
- **Assistant**, the drawer below it: open the door and an assistant (an MCP client) can read the notebook and do the changes it is asked to, by the same steps as you. It needs the address and the code the drawer shows. Shut the door and it is out. Its tools are listed in [docs/assistant-tools.json](docs/assistant-tools.json).
- Dresses, tops, skirts and trousers have patterns so far. A gap drawn up the middle of the front is cut as an opening: it hangs open, and cannot be buttoned or wrapped yet. Cloth drawn down a hanging arm is cut as a sleeve; a pattern can also be told it has sleeves or none (**More**, on its slip).
- A hem can be cut into teeth, scallops, waves or tabs, on the pattern: **Cut line**, under the hems. Sleeves, necklines and seams stay plain.

Keys: P pen, C crayon, E eraser, M pins, R edge, T tracing paper, Ctrl/Cmd+Z undo.

## Credits

Body from MakeHuman (CC0), as packaged in MPFB. Movement from Quaternius' Universal Animation Library (CC0). The walk is a recording from the [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) by ACCAD, The Ohio State University (CC BY 3.0), fitted to the figure. `npm run body` rebuilds `public/body.glb` from the first two; `scripts/add-walk.ts` then puts the walk in. The bodice and sleeve pattern is FreeSewing's Bella (MIT). Physics: Jolt. 3D: three.js. Icons: Lucide. Type: Outfit and Shantell Sans (OFL).

What garments, shapes, cloths and poses there are is data, in [src/library](src/library). Every picture, texture and typeface is listed with its source in the style guide, under Assets.

MIT licensed.
