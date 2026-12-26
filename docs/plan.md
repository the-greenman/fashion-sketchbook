# Plan

Three kinds of thing, kept apart:

- **To build**: agreed, and goes into the sketchbook.
- **Tests**: built apart from the sketchbook to answer one question, then thrown away. Nothing moves from a test into the sketchbook until it has been tried and agreed.
- **Notes**: worth remembering. Nobody is working on them.

What the sketchbook does today is in the [README](../README.md), and how it is made in [architecture](architecture.md). Nothing below is in it yet.

## To build

**The style and interaction guide**, made and waiting for review. It is `styleguide.html`; its rules are in `src/app/guide.ts`. The new look is already in the shared components on the working branch. What happens next, in this order, only for rules that are agreed:

1. The look, in the sketchbook.
2. Pen and fingers: choosing and moving with fingers, undo and redo by tapping, a redo button, left hand.
3. The levels: dressing apart from drawing, then parts, then prints.

The pattern step (below) is a test first. If it works it comes before parts and prints, because both are laid on pattern pieces.

## Tests

| Question | How it is tried | Where it stands |
|---|---|---|
| Is it fast enough, and does the pen feel right, on the real tablet? | Use the sketchbook on an iPad with a pencil | Tried, works well |
| Does moving between outfit, garment, part and print feel natural? | A clickable page with one dress | Tried, works. Dressing and drawing need to be further apart |
| Can a finger hold while the pen draws, on the real tablet? | The practice sheet in the guide | Made, waiting to be tried |
| Does cleaning the pencil edge make the cloth satisfying? | Four sketched garments sewn both ways | Made. A little calmer, but wobbly sides, torn hems and holes remain. Not enough by itself |
| Does a real pattern block, fitted to the drawing, make the cloth satisfying? | One bodice and skirt from FreeSewing, sewn beside the same drawing | Not made. The next test to make |
| Does a drawing land right if the figure stands like the notebook's? | One stance, one drawing | Not made |

## Notes

### Levels: dressing and drawing

Putting an outfit together and drawing a garment are different work, and today they share one page and one set of tools. They become levels:

- **Outfit**: compile it from garments drawn anywhere. Wardrobe open, no drawing tools.
- **Garment**: draw it. Tool roll out, this garment close, the rest faint.
- **Part**: one area's cloth, colour or print.
- **Print**: its own page.

An outfit then only refers to garments. Open question: when a garment is worn in two outfits and is drawn on in one, does the other change too? Today each page has its own copy, so it does not.

### From drawing to pattern to cloth

Today the pencil edge itself is sewn, front to back. A rough drawing is right; a dress sewn along a rough edge is not. Dressmaking puts a pattern in between, and so should we:

- The drawing stays as rough as it was drawn, and is never replaced.
- The pattern is made from it: clean curves, true corners, a front and a back that match along their seams, shaping, a finished hem. It lies over the drawing and can be pulled into shape.
- The cloth is sewn from the pattern.

Cleaning the outline alone was tried and is not enough, so the pieces should come from real pattern blocks, fitted to the outline and to our figure's measurements. [FreeSewing](https://freesewing.dev) is the first candidate: MIT, JavaScript, runs in the browser, and has a bodice block (`bella`) and a skirt (`sandy`). GarmentCode is richer, but it is Python, so it would need a server. Open question: a drawing no block fits needs its own clean outline as a fallback.

### Parts and prints

One garment can have areas with their own colour or print.

- An area is not a seam. The garment is still sewn as one, so areas cost the simulation nothing. If two parts must move differently they are two garments, as Separate makes now.
- A print is its own page in the notebook: one repeat, its size on the cloth, how it repeats. It belongs to no garment, so several parts can use it.
- The level is what is looked at. Page, Turn and Walk are how. Either can change without the other.
- Known weakness: a print is laid on flat from the front, so it stretches where the cloth turns away at the sides.

### A garment's own history

Cuts and separations can be taken back at any time. Other changes to a garment (drawing on it, its cloth, its seams) can only be undone in order, with everything else, for the last 20 steps, and not after closing the page. Ink is never rewritten, so earlier versions of one garment could be kept and shown as a strip to go back to. Open question: how many to keep, since each is a full picture.

### The notebook's figure

A drawing made over a printed figure follows that figure: weight on one leg, a hand on the hip. Ours stands straight, so a photo's drawing is bent to fit, and a boot can land between the legs. Better to bend the figure: a page would have a stance, as it has an angle, and the drawing would stay as drawn. A notebook repeats a few figures, so each is traced once. The hand on the hip is the risk.

### Keeping and sharing

Drawings live in one browser, and clearing its data loses them. First a whole sketchbook saved to a file and opened again, later sync. Hosting is static files on Cloudflare.

### Cloth

The narrow mermaid dress shows holes at its hem in Walk. Wide skirts fall close and bunch between the knees; garments do not push each other; no gathers or pleats.
