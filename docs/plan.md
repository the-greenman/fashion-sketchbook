# Plan

Three kinds of thing, kept apart:

- **To build**: agreed, and goes into the sketchbook.
- **Tests**: built apart from the sketchbook to answer one question, then thrown away. Nothing moves from a test into the sketchbook until it has been tried and agreed.
- **Notes**: worth remembering. Nobody is working on them.

What the sketchbook does today is in the [README](../README.md), and how it is made in [architecture](architecture.md). Nothing below is in it yet.

## To build

Nothing agreed and waiting.

## Tests

| Question | How it is tried | Where it stands |
|---|---|---|
| Is it fast enough, and does the pen feel right, on the real tablet? | Use the sketchbook on an iPad with a pencil | Waiting to be tried |
| Does moving between outfit, garment, part and print feel natural? | A clickable page with one dress | Made, waiting to be tried |
| Does a drawing land right if the figure stands like the notebook's? | One stance, one drawing | Not made |

## Notes

### Parts and prints

One garment can have areas with their own colour or print. A design is looked at in four focuses: the whole outfit, one garment, one part of it, or the print.

- An area is not a seam. The garment is still sewn as one, so areas cost the simulation nothing. If two parts must move differently they are two garments, as Separate makes now.
- A print is its own page in the notebook: one repeat, its size on the cloth, how it repeats. It belongs to no garment, so several parts can use it.
- Focus is what is looked at. Page, Turn and Walk are how. Either can change without the other.
- Known weakness: a print is laid on flat from the front, so it stretches where the cloth turns away at the sides.

### A garment's own history

Cuts and separations can be taken back at any time. Other changes to a garment (drawing on it, its cloth, its seams) can only be undone in order, with everything else, for the last 20 steps, and not after closing the page. Ink is never rewritten, so earlier versions of one garment could be kept and shown as a strip to go back to. Open question: how many to keep, since each is a full picture.

### The notebook's figure

A drawing made over a printed figure follows that figure: weight on one leg, a hand on the hip. Ours stands straight, so a photo's drawing is bent to fit, and a boot can land between the legs. Better to bend the figure: a page would have a stance, as it has an angle, and the drawing would stay as drawn. A notebook repeats a few figures, so each is traced once. The hand on the hip is the risk.

### Keeping and sharing

Drawings live in one browser, and clearing its data loses them. First a whole sketchbook saved to a file and opened again, later sync. Hosting is static files on Cloudflare.

### Cloth

Wide skirts fall close and bunch between the knees; garments do not push each other; no gathers or pleats.
