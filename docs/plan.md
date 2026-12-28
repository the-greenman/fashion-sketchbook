# Plan

Three kinds of thing, kept apart:

- **To build**: agreed, and goes into the sketchbook.
- **Tests**: built apart from the sketchbook (under `lab/`) to answer one question, then thrown away. Nothing moves from a test into the sketchbook until it has been tried and agreed.
- **Notes**: worth remembering. Nobody is working on them.

What the sketchbook does today is in the [README](../README.md), and how it is made in [architecture](architecture.md). How it should look and behave is the guide (`styleguide.html`, rules in `src/app/guide.ts`): each rule says where it stands and what differs today, so the guide is also the list of what is left. Counted on 2026-12-28: 51 rules and parts are as the guide says, 30 partly, 5 not built, 2 wait for a test on the tablet. The basket (I47) is built but for emptying it, and the scissors (I48) but for seams that cross and trousers. Paint on cloth (I49) is built on the sheet of pieces, and not on the figure. Only the page (I50) is written for review and not built.

## Where it stands

Built and on the screen: the notebook open at its outfits; the four places (sketch, tracing, pattern, figure) and the Pieces sheet; the way you came, the way back, and the sheets that could come next; the wardrobe, from which any outfit wears any cut garment; photos lifted onto a sheet; poses for sketching; patterns for dresses, tops, skirts and trousers, with sleeves; cloth, dye and print for a garment and for a piece; what goes over what; a picture and a 3D file out; the notebook kept in the browser; an assistant through the relay.

Built underneath (2026-12-28): the three seams of [architecture](architecture.md#three-seams). The pattern engine is behind `Cutter`, the open notebook is a `Session` with no screen, and the assistant's tools are decided in the core and written down.

## To build: the road to a full build

In this order. Each stage starts in the guide (B10), and ends with the walk-through passing at three sizes. A stage marked **waits** needs a test or an answer first.

### 1. The notebook's shape, and the way about

Built on 2026-12-28, but for the last two lines: saved work version 9 (outfits wear garments), the trail and Back, an undo that stays with its sheet, the notebook page, the wardrobe, the empty outlines.

Left of it:

1. **Throwing away** a sheet, a try, a garment, an outfit. Taken back with Undo. Until then a new sheet or a traced garment cannot be undone either.
2. **A copy** of a garment. (A name of your own for a garment or an outfit, and saying what kind a garment is, are in the More fold.)
3. **At a garment, the outfits that wear it**, in the pile beside it (I18).
4. A phone has no room for the way you came; it shows only the way back.

### 2. Making

| What | Guide | Waits for |
|---|---|---|
| Layers that sit right: an inner garment is held close where an outer one covers it | I26 | Test A is back: build it for a tucked top first, acting only where cloth comes through; a full skirt under a top needs the owner's eye |
| ~~A piece's own cloth in the fall~~ | I12, I19 | built 2026-12-28: a piece of another cloth falls as that cloth (weight, stretch and stiffness; how lively is still one number for the garment) |
| Cuts of your own: a line across the pattern parts its pieces. Scissors on the mat use the same line. | I12, I23, P1 | nothing: Test C says yes, from the front |
| Paint on the figure itself (I49) | I21, I23 | paint on the flat pieces is built; on the figure, Test D's two changes are still to do (a dab across a seam, and stopping the pen at the body) |
| Pins put in and taken out, and moved with the keys | P21 | nothing |
| A slit: a pin of its own kind on a side seam | note *Slits* | cuts of your own |
| The sheet shows a piece's print; twins told apart | I19 | nothing |

### 3. Hands

Two fingers move and enlarge the sheet, undo and redo by tapping, a redo button, tools on the other side for the left hand (I2, I4, I7, P4). The finger that holds while the pen draws, and the mark shown before the pen lands (I5, I8), **wait** for the owner's test on the tablet.

### 4. Keeping

A whole notebook saved to a file and opened again; more than one notebook; hosting on Cloudflare (static files). Sewing moved off the page's own thread (I17). Sync through a Worker that fills `BookStore` over R2 is a note.

### 5. The assistant

Offers (changes shown in chalk and not done, taken or left as one step); the list of changes on the screen; a pen stroke written down as a step of its own; undo for the assistant, once undo is in the session.

## Tests

| | Question | How it is tried | Where it stands |
|---|---|---|---|
| A | Does holding an inner garment close, where an outer one covers it, stop it showing through? | Five pairs of garments sewn in Node, standing and walking, counted before and after (`lab/private/exp-held-in`) | **Partly** (2026-12-28). A top tucked into a skirt: yes, what showed through fell from 13 cm² to almost none, and a step takes no longer. A very full skirt under a top: it no longer comes through, but it becomes a skirt gathered at the top's hem, which is not the skirt as drawn. A skirt that already sat well is made narrower for nothing, so the rule needs to act only where cloth does come through. Below the hips nothing holds, so a skirt under a tunic still shows. Lumps of 1 to 2.5 cm stay, hidden by drawing the outer garment in front. Seen only in a flat picture made for the test, never on the screen |
| B | Can one garment fall as two cloths? | A denim bodice on a chiffon skirt and the reverse, standing and walking, in a copy of the solver's adapter in Node (`lab/private/exp-piece-cloth`) | **Yes** (2026-12-28). Weight, stretch and stiffness can be set for each piece; each part then falls as its own cloth, and a step takes no longer. Every mix tried stayed whole. A heavy skirt on a light bodice pulls the waist down 15 mm when walking, and one thread at the seam stretches for a moment: true to cloth, but it may look poor. How long a cloth swings, and how it grips, stay one number a garment. Not tried: in the browser, sleeves, trousers, two garments at once |
| C | Can a line drawn on the figure be laid onto the flat pieces? | Fifteen lines across skirts, bodices and sleeves, each sewn to a finished garment (`lab/private/exp-seam-line`) | **Yes** (2026-12-28), for a line drawn from the front on the garment at rest. The cut lands within 1 mm of the drawn line on a skirt and 2 to 5 mm on a bodice or sleeve; it crosses seams and darts cleanly; the halves come out as pieces of their own with names that stay when the line is redrawn; the garment hangs as before. To watch: at the side of the body, where cloth turns away, the line is carried straight on unseen; a wavy line is smoothed; two lines that cross are not handled. Not tried: from behind, trousers, a line drawn on cloth that has fallen |
| D | Can paint put on the dressed figure stay on the cloth and show on the flat pieces? | One picture a garment in the layout of its pieces, tried in Node and on the real stage in a browser (`lab/private/exp-paint`) | **Yes, with two changes** (2026-12-28). Every triangle has one place on the sheet, to scale, in dresses, tops, skirts, sleeves and trousers. Paint stays on through hanging and walking. Change 1: a touch near a seam must also leave a dab on the piece sewn to it, or a stroke along a seam loses up to 8 mm on the far side. Change 2: the pen paints through a hanging arm, so something must stop it at the body. A picture at a millimetre a dot is 11 to 18 MB a garment in memory, about 115 kB saved. Not tried: a real tablet, the eraser, saving, the 3D file, paint after a pattern is cut again (pieces move on the sheet, so where each lay must be kept) |
| E | Does an assistant get in with the code from the drawer? | A script that knows only the address, and does what an MCP client does: finds the sign-in, registers, gives the code, takes a token, calls | **Yes** (2026-12-28). A wrong code is turned away. Found on the way: the relay gives one code until its ten minutes end, so the drawer's "A new code" button was taken out; and the relay's sign-in page speaks of "your editor" and "the Agents panel", which are srs-web's words. Not tried with Claude Code itself |
| F | Can a finger hold while the pen draws, on the real tablet? | The practice sheet in the guide | Made, waiting for the owner |
| G | Is a full outfit (three garments, sleeves) fast enough on the tablet? | The sketchbook on an iPad | Waiting for the owner |

Done, and their answers:

| Question | Answer |
|---|---|
| Is it fast enough, and does the pen feel right, on the real tablet? | Yes (owner) |
| Does moving between outfit, garment, part and print feel natural? | Yes. Dressing and drawing needed to be further apart, and now are |
| Does cleaning the pencil edge make the cloth satisfying? | Not enough by itself |
| Does a real pattern, fitted to the drawing, make the cloth satisfying? | Yes. In the sketchbook |
| Does a drawing land right if the figure stands like the notebook's? | Yes. In the sketchbook |
| Does the relay take a page that is not srs-web? | Yes, with a relay key. In the sketchbook |

## Open, for the owner

Work does not wait on these: each has the choice that will be built unless told otherwise.

1. A brand-new notebook opens at a blank sketch; one with outfits opens at the notebook page.
2. A sheet keeps its own pose and photo when sketches belong to outfits.
3. A relay key for each person, until the sketchbook has an address of its own that the relay can know.
4. The nose line on the blue figure stays out.

## Notes

### Pieces: what else

- An entry for a piece the pattern does not have now (sleeves taken away) is kept, and comes back with the piece.
- **Guessing from the drawing** (owner, 2026-12-27: "guess the cuts from the drawing if it uses different colors or draws the lines as panels"; 2026-12-28: "Let's add it later. Simple first"). Two guesses, the first much cheaper. Which piece is which colour: for each piece, the drawing's colour where the piece lies on the page. Where the cuts are: a border between two flat areas of colour, or a pen line from edge to edge, offered as a line of *cuts of your own*. Either is an offer, shown in chalk and taken with one button, since shading or a drawn print will sometimes read as a panel.
- Shaping at a seam (a dart, flare let in) is more than a line across a piece.

### The assistant: what else

- The relay allows 30 seconds for an answer and 700 KB for one, and one open tab for a door. Pictures are small (200 by 300 for a sheet).
- **Kept in SRS instead?** Not now (owner, 2026-12-28: "The notebook does not need to be SRS"). What fits later is a way out and in: outfits as containers, garments as records, "cut from" and "worn in" as relations, through `BookStore` or an export.
- A script or a second engine can drive a notebook with no browser: a `Session` and `deskOf(session)`.

### The pattern engine: what else

- An engine on a server (GarmentCode is richer, and Python) would make cutting wait. That changes `Cutter` and `World` and nothing above them.
- The house cutter refuses little: a shape far too small for its kind is still cut.
- Coats have no pattern. The waist is always at the figure's waist, and the drawn hem is used for the back as well.

### Parts drawn on a sheet of their own

A posed sketch shows a sleeve, but cannot be measured for one: the arm is bent, and half of it is hidden. So the sleeve is drawn again, where it can be: on a sheet of its own in the pattern, with the dummy's arm held straight out and the sheet showing just the arm. What is drawn there is how long the sleeve is and how wide along its length, which is exactly what the cutter needs (`Sleeve.end` and `Sleeve.half` in `core/sleeve.ts`), so nothing has to be guessed from a pose.

- Feasible with what is there: a pose for the dummy is a turn of its arm bones, the sheet already shows only part of the page for a pattern, and thread and pins hold any outline.
- New to design: a pattern with several sheets (body, sleeve, later collar or cuff), how they lie in the piles, and that the two sleeves are one sheet unless they are parted.
- The same for looking: the sketch laid beside the pattern, to draw from by eye, without going back to the drawing table. It is a picture beside the sheet, so it costs little. Where it lies on a tablet, next to the figure, is the open question.
- Details work the same way: sketched on the part's sheet, then joined to the garment. See *Filling a drawing*.

### Other notebooks: cloth and prints

Making a cloth or a print is drawing, but not drawing a garment, so it wants a place of its own: a pad of swatch cloth beside the pads of paper, where one sheet is one repeat of a print. A print made there shows up among the prints of every pattern. Before it is built it needs its flow drawn in the guide: how you get there from a pattern, and back.

Painting straight onto the garment on the figure was liked in the screen before this one. It is a third place for the same thing: a print made for one garment, where it falls. It comes back with paint on cloth (I21).

#### Paint on cloth: the whole flow (I49)

| Step | What you do | Where it stands |
|---|---|---|
| 1 | Cut a pattern, and go to its sheet of pieces | built |
| 2 | Take the pen, crayon or eraser from the roll and draw on a piece. The stroke stops at the piece's edge. A tap still chooses a piece | built |
| 3 | The figure beside the sheet wears the paint at once, and so does every outfit that wears the garment | built |
| 4 | Undo takes a stroke back. Paint is kept with the notebook | built |
| 5 | Draw on the figure itself, and turn it to reach the back. The same paint shows on the pieces | **To build.** Needs Test D's two changes: a dab on the piece sewn across a seam, and stopping the pen at the body |
| 6 | Paint follows its cloth when the pattern is cut again or a seam of your own divides a piece | **To build.** Paint is kept by piece and stretched into the piece's new box; a piece that the scissors divide loses it |
| 7 | Paint is in the picture and the 3D file | **To build** |
| 8 | A piece shown large on its own sheet, to paint a detail | **Note.** Waits for Only the page (I50): the same two fingers would pull a piece larger |
| 9 | Paint carried from one garment to another, or a painted motif kept as a print | **Note** |

#### The tracing stage: what is being tested

Trials are on the page `trials.html` (**Tests**, not built into the sketchbook):

1. **Only the page (I50).** Pulling the page larger with two fingers slides the table away; a strip of the colours last used stays by the tools; Whole page brings the table back. The corner is not used: it already turns a sheet over. **Test**, liked; to build on every sheet alike (I53).
2. **A cleaner thread (I34).** **Built** after the trial: the thread is one smooth curve held by its pins, a tap on the thread puts a pin in, and a pin's slip makes it a corner or takes it out. Still to build: a ring on pins that lie under one finger, and moving pins with the keys.
3. **Makings (I52).** **Built** as far as the table in *Standard elements, by kind and by side* says: kept on the garment, offered by kind and side, marked on the sheet, and cut for an open front, a slit and a vent.
5. **Shapes from a drawer (I54).** **Built** for necklines (eight) and hems (five): a library of shapes written as a few pins without a size (`core/detail.ts`), put on by the command `put_shape`. A kind of garment is one whole in `core/kind.ts`: its names, whether it can be cut, its makings and its shelves of shapes. **To build**: shelves for sleeves, cuffs, collars and waists. Sleeves wait for the study in `lab/private/experiments/sleeves`.
4. **Alike, pin by pin (I51).** **To build.** Each pin has a twin; a pin can be let go alone (an off-the-shoulder dress), and brought back.

#### Sleeves in detail: the plan

A study (an agent's, in `lab/private/experiments/sleeves`, with its report, script and picture) ran 15 sleeves through the real pattern engine and cloth solver, standing, in cotton. **Gathering works**: a longer edge is already sewn to a shorter one, because seams are joined by the names of their stitches.

| Sleeve family | Where it stands |
|---|---|
| Lengths, flared, bell | Can be cut today from two numbers the sleeve already has |
| Puff, bishop, gathered cuff | Ran in the study. Needs one fix: a seam's thread takes the shorter of its two lengths, not the mean |
| Shirt cuff | Ran as a closed band. Needs the engine to take more than one piece for an arm. Placket and buttons not tried |
| Half-circle flounce | An extra piece, no gathering. Not run |

Known limits from the study: a gathered seam ends 15 to 20% longer than asked, and the cause is not found; folds are coarse, about 5 cm wide; a puff sags in soft cloth; walking in a gathered sleeve was not run; an arm held out ran once and stretched the armhole seam.

Order of work, smallest first. All **To build**; nothing here is in the sketchbook yet.

1. A shelf of sleeve lengths and flares in the Shapes drawer (I54), for kinds that have sleeves. **Built**: seven sleeves, chosen on the pattern, both alike.
2. The thread fix, then puff and bishop on the same shelf. **Built**: a seam is as long as its shorter side, a free edge can be drawn in, and Puff and Bishop are on the shelf. A puff is modest in soft cloth, as the study said.
3. More than one piece for an arm: bands, cuffs, flounces.
4. A sheet of its own for the sleeve in the garment's pile: the arm held out, with thread and pins. The figure lifts that arm only while that sheet is in front. **Test first**, on the trials page.
5. Close-up: two fingers enlarge the sheet (I50); a tap on a cuff or collar brings the figure close, and the way back steps out. **Test first.**

Ruled by the owner: when the page is enlarged the figure stays as a small inset (I50); both sleeves are one until parted.

What the pen is for on a tracing: the tracing is the garment drawn again on the straight figure, front and back, with only its own lines. The pen there is for what a thread cannot hold: seams, panels, pockets, trims, where a print sits. With a taut thread the pen no longer has to carry the outline as well.

### Standard elements, by kind and by side

Each kind of garment has standard elements, and each element belongs to a side. They are the makings of rule I52, kept in `core/kind.ts`: one list, and each kind names its own. A new kind (a cloak, a jacket) is one more entry that names its elements, its shelves of shapes, and whether it is cut.

Three steps for each element: **said** (kept on the garment, offered on the slip of its side), **marked** (a quiet mark on the sheet), **cut** (the cloth is cut for it, and the figure shows it). Between marked and cut there is **sewn on** (built 2026-12-28): every element that is marked and not cut shows on the figure as buttons and lines of stitching that move with the cloth (`trimsOf` in `core/making.ts`, drawn by the stage). So "no" in the Cut column below means sewn on, except *At the neck*, which is only said.

| Element | Kinds | Side | Choices | Said | Marked | Cut |
|---|---|---|---|---|---|---|
| The front | top, dress, coat | front | closed, buttons, zip, open | yes | yes | open only |
| Shaping | top, dress, coat | front, back | plain, darts, panel lines | yes | yes | no |
| The back | top, dress | back | closed, zip, buttons | yes | yes | no |
| At the neck | top, dress, coat | both | plain, collar, hood | yes | no | no |
| At the waist | skirt, trousers | both | plain, band, elastic, tie | yes | yes | no |
| It fastens | skirt | both | pulls on, at the side, at the back | yes | yes | no |
| The fly | trousers | front | none, zip, buttons | yes | yes | no |
| Below the waist | skirt, trousers | front, back | plain, pleats, darts | yes | yes | no |
| A slit | skirt, dress | both | none, one side, the other, both | yes | yes | yes |
| At the hem | skirt, dress, coat | back | plain, vent | yes | yes | yes |
| The hems | trousers | both | plain, turned up | yes | yes | no |
| Sleeves | top, dress, coat | both | a shelf: as drawn, none, 9 styles | yes (on the pattern) | no | yes |
| Neckline, hem | by kind | front | shelves of shapes | yes | it is the edge | yes |

What each uncut one needs, cheapest first:

1. ~~Buttons, a zip, a fly, turned hems~~: **built** as things sewn on. Left: they are plain dots and lines (no button shape, no zip teeth, no relief), and they are not in the pictures or 3D files sent out.
2. **Panel lines**: a seam of one's own (already built for the scissors) laid along the marked line, so the pieces can take their own cloth.
3. **A waistband, a cuff, a collar**: a second piece sewn to an edge. Needs more than one piece per edge in the engine (the sleeve plan's step 3), and uses the gathering fix.
4. **Darts and pleats**: cloth taken in or folded. Darts change the flat piece; pleats need gathering at the waist. An engine test first.
5. **A hood**: a kind of its own on the head. A note.

Known rough edges (2026-12-28): a slit is cut along the garment's own side, to 30 cm or six tenths of its length, and its height cannot be changed yet; a piece with a slit in it shows on the Pieces sheet as two parts; marks are thin on a small garment; the back's elements can only be said from the back sheet.

### Pins and curves

Pins can be moved, not yet put in or taken out. Handles that bend a curve are left out on purpose (I34): drawing a stretch again does that job. If drawing again proves too touchy on a tablet, handles could be something a pin shows only when asked.

### Slits

A slit is a seam left open from the hem up. From the front a side seam is the edge of the drawing, so a side slit cannot be drawn: it is said on the pattern, with a pin of its own kind on the side of the thread. The seam is open from that pin down to the hem; slide it to change the height, take it out to close the seam. An opening drawn up the middle of the front, from the hem to above the waist, is read from the edge itself and cut open (built 2026-12-28: a shirt, a jacket, a coat; the back stays whole, and a gap that stops within 8 cm of the neck runs through to it). A slit anywhere else (a short one at the hem, off to one side) is a snip with the scissors, and waits for them. The two edges of a slit will not feel each other; a wrap that overlaps belongs with *Cloth over cloth*.

### Cloth over cloth

Garments do not push each other in the solver, which is the hard part: cloth against cloth is a research subject of its own, and costly on a tablet. Three steps, cheapest first:

1. Drawn in front (there): the outer garment wins where the two are within five centimetres. It fails where the inner one stands further out, as a wide skirt does under a top.
2. Held in (to build): where an outer garment covers an inner one, the inner one is held close to the body. That is what really happens to a tucked top or a skirt under a jumper, and it needs no new solver.
3. Real contact (research): the outer garment collides with the inner one. Jolt's cloth does not do this. It would mean another solver, most likely on the GPU.

### Poses

In the sketchbook (I28): a blank sheet of paper takes a pose from the poses drawer, and a new sheet stands as the last one did. Everything after the sketch is on the straight figure: a garment traced off a posed sheet is laid straight, and so is the sketch seen through its tracing paper. The sketch itself is never changed. Still open:

- A sheet that is drawn on keeps its pose. Changing it would mean bending the drawing.
- A photo is stood on the straight figure with dots. It could bring its own pose instead (`poseOf` reads one off the dots).
- Only four poses, all seen from the front.
- The blue figure on the page has its inner lines (`core/relief.ts`), as pen lines like the printed figures of the notebook: where one part lies in front of another, along a fold (under the bust, between the legs, the fingers), and round any gap between an arm and the trunk. No shading and no face. From behind there is little to draw: the seat is one line down the middle.

- Figures drawn half turned (pose and angle together), and legs crossed or one behind the other.
- Sleeves on a bent arm are not read. See *Parts drawn on a sheet of their own*.
- Drawing both sides at once works only on the straight figure.
- Arms go through wide skirts, as before.

### The order of garments

The outfit holds the order, from the skin out, and the usual place comes from the kind of garment (`src/core/kind.ts`). Putting a garment on takes off what it stands in for: a dress takes off a top and a skirt. That is right for a first guess and wrong for a shirt under a pinafore, so the outfit level needs both: the guess, and a list to change it in. Whether a top goes over a dress or under it depends on the top, so the guess matters less than being able to change it. To settle there: a jacket is a coat or a top today, and as a top it takes the other top off, which is wrong.

### Garments snap into place

A garment is drawn on the body, so it already is where it is worn, and dragging one about has been taken out. What is left is to snap what does not sit right by itself: shoes drawn beside the foot, a hat above the head, a photo whose figure stands differently.

### Filling a drawing

The first fill is one plain cloth, so it loses the drawing's details: ruffles, pleats, ties, trims. They become elements of their own, added back onto a seam or an edge: a ruffle is a longer strip gathered onto a shorter seam, a pleat is width folded away at a seam. A pattern has the seams to hang them on, the pencil edge has not. Open question: found in the drawing by the sketchbook, or pointed at by hand? By hand first.

### Patterns, what is left

- Sleeves are cut, from the sleeve FreeSewing drafts with the bodice. Trousers are cut too, from FreeSewing's trouser block above the fork and as drawn below it; they fit loosely. Coats have no pattern yet.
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
