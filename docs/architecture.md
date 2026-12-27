# Architecture

## The one idea

The figure on the page *is* the 3D body, seen square on. Everything drawn is stored in the body's own coordinates (metres). So there is no step that converts a drawing to 3D: turning the figure is a camera move, and the drawing is already in the right place.

To the reader it looks the other way round. In Turn the paper follows the camera (`Stage.stand`), so the page keeps still and the figure turns on it. Only Walk leaves the page behind.

A photo and a pen meet as early as possible: both become ink and an outline. One path serves both from there.

```
pen ───────────────┐
                   ├─> ink + outline ─> pattern ─> sewn mesh ─> cloth simulation ─> picture, 3D file
photo ─ flatten ───┘                             ▲
              cloth + colour + print + paint + sketch over it
```

## Layers

| Layer | Holds | May import |
|---|---|---|
| `src/core` | The data model and every decision: outlines, patterns, seams, inflation, photo reading, smoothing. Runs in Node, no browser. | itself |
| `src/adapters` | One file per outside thing: glTF body, Jolt, animation, IndexedDB, GLB export, saving files | core |
| `src/stage` | Drawing: three.js scene, ink canvases | core |
| `src/ui` | Components and tokens. No knowledge of clothes. | itself |
| `src/app` | `studio.svelte.ts` and `photo-import.svelte.ts` hold behaviour with no markup; `.svelte` files hold markup with no behaviour | all |

`tests/layers.test.ts` enforces the table, and that components take every colour from `src/ui/tokens.css`. The style and interaction guide is `/styleguide.html`: the real components, and numbered rules from `src/app/guide.ts`. A change of look or behaviour starts there, and so does every component: `PARTS` in `src/app/guide.ts` lists them all, and a test keeps its claim of what the sketchbook uses true. `src/core/touch.ts` decides what pen and fingers mean; so far only the guide's practice sheet uses it.

Two interfaces are meant to be swapped: `ClothSim` (`src/core/sim.ts`) and `BookStore` (`src/core/store.ts`).

## Data

Plain JSON (`src/core/book.ts`), with pixels kept beside it in a blob store.

| Thing | Is | Does not know |
|---|---|---|
| `Cloth` | how it falls, its surface, shine, how sheer | any colour or shape |
| `Print` | one repeating motif | the cloth and its colour |
| `Made` | one cloth, one colour, one print, and how much of the sketch lies over them | any shape |
| `Piece` | what kind of garment it is, its outlines (boots have two), the `angle` it was drawn from, the `pose` it stands in, seam corrections, how its pattern is cut, the sketch (`ink`) and the `paint` for front and back, the piece it came `from` | what it is made of |
| `Page` | what is worn, from the skin outwards: piece + `Made`; the `angle` the figure is turned to, and its `pose` | pixels |

- **The sketch, the cloth and the paint are three layers.** The sketch says what the garment is; its pattern and first colour are worked out from it. Paint lies on the cloth and never changes the shape. Nothing writes back into the sketch.
- `tile` in `src/stage/ink.ts` is the only place where colour, print and surface meet.
- Copying a piece copies the outline and shares the ink. Ink is never rewritten, only replaced, so a copy and its original part ways at the first new stroke. The same rule makes undo a list of earlier books.
- Cutting makes new pieces with new outlines over the same ink. The original stays, marked `apart`. So a cut can be taken back at any time (`putBack`), not only while Undo still remembers it. A small part that is no garment by itself is an offcut and keeps its garment's kind.
- **What a line encloses** (`src/core/line.ts`): any touch of the pen counts, however light. A drawing that encloses nothing is worn down to one pixel to find its ends (`openEnds`), and the ends are paired, nearest first, into the fewest joins that would close it.
- **Separating** (`src/core/separate.ts`) shares a drawing out between scribbles: each spot joins the scribble it is easiest to reach, and crossing a colour edge is dear. Each part gets its own ink, which carries on in its own colours a little way under whatever is worn over it.
- `kind` orders layers, fills the wardrobe's shelves and says how a piece stays on: skirts and trousers hang from their top edge, shoes and socks follow the skin and are not simulated.
- `parseBook` upgrades version 1 books, which had one outline and no kind, and version 2, where one material held cloth, colour and print together. Up to version 3 the figure was a fifth wider, so those drawings are drawn in with it, once.

## From drawing to pattern to cloth

`tailor` (`src/core/pattern.ts`) reads the neck, straps, hem and width off the drawn outline and cuts flat pieces to match: a bodice trimmed from the block, and six gores each as wide as their share of the drawn silhouette times a fullness. `sew.ts` joins them round the body. Every thread rests at the length it has on the table, not at the length of a puffed-out outline, which is what used to make the cloth ragged. `noPattern` says in words why a garment has none; those are sewn along the pencil edge by `sewGarment`.

## Drawing from any side

A page can be turned. Each piece remembers the angle it was drawn from, and `sewGarment` hands the usual sewing code a figure turned to face that way, then turns the result back. So the code that finds seams only ever sees a drawing from the front. On a page, pieces drawn from that angle lie flat; the others show as they hang.

A shoulder that points at the reader cannot be in a sleeve anyone could see, so there the arm comes out through a cut hole (`armholes`). Real sleeves have to be drawn from the front or the back.

## Poses

A page has a `pose` (`src/core/pose.ts`): how far each limb, the back, the hips and the shoulders lean, in degrees. No pose is the straight figure. The dots on a photo give one too.

- **Patterns are always cut straight.** `Posing.flat` carries an outline from its pose to the straight figure, with the same bend that lays a photo on the page. The cloth is hung there, then the figure moves into the pose wearing it (`Walker.lean`). The colours are still read from the drawing as it stands on the page.
- **What is worn on a page stands as the page does.** On a page in another pose a piece is drawn again to match, and keeps the first drawing beside it (`Piece.drawn`), so no picture is ever bent twice. Drawing on it drops the first one.
- **A drawing can say how its own figure stands.** `Piece.drawn.joints` and `.sleeves`, given with the dots of Fit to figure (`gripAt`, `drag` in `src/core/register.ts`, the same dots as on a photo). They count before the pose. Without them each sleeve is guessed from the outline: the upper arm must lie inside it, give or take a centimetre.
- **The figure has the measures of a printed croquis**: a head of 24.5 cm with a narrow chin, a slim neck, and shoulders in one straight line from the neck to the tip. `scripts/build-body.ts` bakes that in; run `scripts/build-block.ts` after it, and `scripts/build-guide.mjs` for the guide's pictures. Its edge (`silhouette`) is what stands under a drawing while it is fitted.

## Wind

The solver works in a frame that makes only part of the figure's journey (`Walker.air`); the result is carried to where the figure is. So wind is a dial and not a force: at 0 the cloth never notices it is travelling, at 1 it feels all of it. It is off by default. On four drawn garments, legs start to come through skirts from about 0.2.

## Choices

| Need | Uses | Instead of |
|---|---|---|
| Cloth | Jolt Physics (WebAssembly), one kinematic hull per bone | writing a solver |
| Seams from a drawing | body distance and bone direction, after Turquin and others, 2007 | server-side pattern models |
| Patterns | FreeSewing's Bella bodice, drafted once for our figure by `scripts/build-block.ts` into `src/core/block.json`, and six gores of our own | drafting a bodice ourselves, or shipping the library |
| Volume where there is no pattern | one Poisson solve: its square root turns any strip into a tube | templates per garment type |
| Meshing | Delaunator + Constrainautor | own triangulator |
| Pen | perfect-freehand on a canvas | a whiteboard SDK |

## Known limits

- One figure. Sleeves have no pattern, so they smear when an arm bends far. **Draw both sides at once** needs the straight figure. Shoes follow the foot, but a shoe drawn beside the foot stays beside it.
- Drawn from the side, garments have no sleeves. On a turned page, flat drawings lie over the hanging ones, whatever the layers say.
- A garment drawn with a boot joined to its hem tears about on the walk. Separate it first.
- Garments do not push each other. The outer one is drawn in front.
- Only dresses, tops and skirts without sleeves, drawn from the front, have a pattern. The rest is two flat panels along the pencil edge. No gathers, pleats or thickness anywhere.
- A garment from a pattern costs the solver about twice as much.
- All of a drawing's colours kept on the cloth are laid on flat from the front, so they stretch a little towards the sides. A chosen colour or print follows the grain.
- Sleeves drawn touching the body fuse with it and ride up when the arms move. Leave a gap, or cut them.
- A strap the drawing only half reaches may run up the back and end at the shoulder.
- Hands pass through sleeveless garments.
- Steps shorten for narrow hems. `strideFor` was fitted to four drawings.
- Sewing blocks the page for up to half a second a piece; move it to a worker when that hurts.
- The figure must be lined up by hand on a photo, though the first guess is often close. A figure drawn half turned is taken as seen from the front.

`grep -rn "shortcut:" src` lists the deliberate ones, each with when to replace it.

## Hosting

`npm run build` gives static files, which Cloudflare Workers static assets can serve as they are. Shared or synced sketchbooks would add one Worker that implements `BookStore` over R2.
