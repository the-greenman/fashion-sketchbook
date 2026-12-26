# Plan

Three kinds of thing, kept apart:

- **To build**: agreed, and goes into the sketchbook.
- **Tests**: built apart from the sketchbook to answer one question, then thrown away. Nothing moves from a test into the sketchbook until it has been tried and agreed.
- **Notes**: worth remembering. Nobody is working on them.

What the sketchbook does today is in the [README](../README.md), and how it is made in [architecture](architecture.md). Nothing below is in it yet.

## To build

**The style and interaction guide** (`styleguide.html`, rules in `src/app/guide.ts`) says how the sketchbook should be. It is still growing. Each rule carries where it stands, and what differs today, so the guide is also the list of what is left. Its parts (P1 and on) are designed ahead of the sketchbook: a part marked to build is a real component in `src/ui` that no screen uses yet. What happens next, in this order, only for rules that are agreed:

1. The outfit level: dressing apart from drawing, with the order of garments (I10, I11, I26). It replaces **Wear over what is on**, which mixes the two.
2. Drawers and rolled slips, so that nothing closes for good (I22).
3. Pen and fingers: choosing with a finger, moving and enlarging the page with two, undo and redo by tapping, a redo button, left hand (I2, I4, I7).
4. Parts, then prints. Both are laid on pattern pieces.

## Tests

| Question | How it is tried | Where it stands |
|---|---|---|
| Is it fast enough, and does the pen feel right, on the real tablet? | Use the sketchbook on an iPad with a pencil | Tried, works well |
| Does moving between outfit, garment, part and print feel natural? | A clickable page with one dress | Tried, works. Dressing and drawing need to be further apart |
| Can a finger hold while the pen draws, on the real tablet? | The practice sheet in the guide | Made, waiting to be tried |
| Does cleaning the pencil edge make the cloth satisfying? | Four sketched garments sewn both ways | Made. A little calmer, but wobbly sides, torn hems and holes remain. Not enough by itself |
| Does a real pattern, fitted to the drawing, make the cloth satisfying? | Four drawn dresses: a FreeSewing bodice and six gores each, beside the same dress sewn from the pencil edge | Yes. Agreed, and now in the sketchbook |
| Does a drawing land right if the figure stands like the notebook's, and can it still be cut from a pattern? | Three photographed dresses: the figure takes the pose of the dots on the photo | Yes to both, see [poses](#poses). Not agreed yet |

## Notes

### Poses

Tried on three photographed dresses (I28). The dots that line up a photo are enough to turn the figure's bones, so the figure stands as the notebook's does. The step that bends a photo onto the page works between any two poses, so it also straightens a drawing: the pattern is cut on the straight figure, as now, and the cloth is worn into the pose. No leg came through, in the pose or in the walk out of it.

- **Pose is half of it, build is the other half.** For its height, our figure is 20 to 40 % wider than the notebook's. Matching the pose alone still leaves drawings bent by 4 to 6 cm; matching both would leave about 3.
- Build is a drawing matter first: a slim figure on the page, the same pattern step. Whether the 3D figure is slim too is a choice to make.
- A page keeps its pose, a garment the pose it was drawn in, next to the angle it already keeps.
- Not solved: figures drawn half turned (pose and angle together), legs crossed or one behind the other, sleeves on a bent arm. Arms go through wide skirts, as they do today.

### Levels: dressing and drawing

Putting an outfit together and drawing a garment are different work, and today they share one page. Pick, Draw and Paint only say what the pen is for. They become levels:

- **Outfit**: compile it from garments drawn anywhere, and set what goes over what. Wardrobe open, no drawing tools.
- **Garment**: draw it. Tool roll out, this garment close, the rest faint.
- **Part**: one area's cloth, colour or print.
- **Print**: its own page.

An outfit then only refers to garments. **Decided:** a garment is shared. Change it and it changes in every outfit that wears it, unless a copy is asked for. In a garment, its page lies on a stack: a sheet for each other outfit it is in, sticking out at the side with a thumbnail on the corner, to be pulled out (the guide has a picture of it).

What has to change: today putting a garment on makes a copy (`tryOn`, `clonePiece` in `book.ts`). Copies nobody has changed can be joined up again when an old book is opened; changed ones stay garments of their own.

### The order of garments

The outfit holds the order, from the skin out, and the usual place comes from the kind of garment (`src/core/kind.ts`). Putting a garment on takes off what it stands in for: a dress takes off a top and a skirt. That is right for a first guess and wrong for a shirt under a pinafore, so the outfit level needs both: the guess, and a list to change it in. Whether a top goes over a dress or under it depends on the top, so the guess matters less than being able to change it. To settle there: a jacket is a coat or a top today, and as a top it takes the other top off, which is wrong.

### Garments snap into place

A garment is drawn on the body, so it already is where it is worn, and dragging one about has been taken out. What is left is to snap what does not sit right by itself: shoes drawn beside the foot, a hat above the head, a photo whose figure stands differently.

### Filling a drawing

The first fill is one plain cloth, so it loses the drawing's details: ruffles, pleats, ties, trims. They become elements of their own, added back onto a seam or an edge: a ruffle is a longer strip gathered onto a shorter seam, a pleat is width folded away at a seam. A pattern has the seams to hang them on, the pencil edge has not. Open question: found in the drawing by the sketchbook, or pointed at by hand? By hand first.

### Patterns, what is left

- Sleeves, trousers and coats have no pattern yet, and are sewn along the pencil edge. FreeSewing has blocks for them, not tried.
- The pattern laid over the drawing, and pulled into shape by hand. Today only the fullness can be changed.
- The waist is always at the figure's waist, and the drawn hem is used for the back as well.
- GarmentCode is richer, but it is Python and would need a server.

### Parts and prints

One garment can have areas with their own colour or print.

- An area is not a seam. The garment is still sewn as one, so areas cost the simulation nothing. If two parts must move differently they are two garments, as Separate makes now.
- A print is its own page in the notebook: one repeat, its size on the cloth, how it repeats. It belongs to no garment, so several parts can use it.
- The level is what is looked at. Page, Turn and Walk are how. Either can change without the other.
- A chosen print already follows the grain of a pattern's pieces. A drawing's own colours are still laid on flat from the front, so they stretch where the cloth turns away at the sides.

### A garment's own history

Cuts and separations can be taken back at any time. Other changes to a garment (drawing on it, its cloth, its seams) can only be undone in order, with everything else, for the last 20 steps, and not after closing the page. Ink is never rewritten, so earlier versions of one garment could be kept and shown as a strip to go back to. Open question: how many to keep, since each is a full picture.

### The notebook's figure

A drawing made over a printed figure follows that figure: weight on one leg, a hand on the hip. Ours stands straight, so a photo's drawing is bent to fit, and a boot can land between the legs. Better to bend the figure: a page would have a stance, as it has an angle, and the drawing would stay as drawn. A notebook repeats a few figures, so each is traced once. The hand on the hip is the risk.

### Keeping and sharing

Drawings live in one browser, and clearing its data loses them. First a whole sketchbook saved to a file and opened again, later sync. Hosting is static files on Cloudflare.

### Cloth

The narrow mermaid dress shows holes at its hem in Walk. Wide skirts fall close and bunch between the knees; garments do not push each other; no gathers or pleats.
