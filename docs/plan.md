# Plan

Three kinds of thing, kept apart:

- **To build**: agreed, and goes into the sketchbook.
- **Tests**: built apart from the sketchbook to answer one question, then thrown away. Nothing moves from a test into the sketchbook until it has been tried and agreed.
- **Notes**: worth remembering. Nobody is working on them.

What the sketchbook does today is in the [README](../README.md), and how it is made in [architecture](architecture.md).

## To build

**The style and interaction guide** (`styleguide.html`, rules in `src/app/guide.ts`) says how the sketchbook should be. It is still growing. Each rule carries where it stands, and what differs today, so the guide is also the list of what is left. Its parts (P1 and on) are designed ahead of the sketchbook: a part marked to build is a real component in `src/ui` that no screen uses yet. What happens next, in this order, only for rules that are agreed:

The sketchbook is built around the guide's four places (sketch, tracing, pattern, figure). Still to build, in the guide's own words where a rule says "Partly there" or "To build":

1. Throwing a sheet or a garment away, and more than one notebook. Saving in the browser is there (`core/book.ts`, version 6).
2. Scissors on the mat, and paint on cloth (I21, I23). `src/core/separate.ts` and `line.ts` wait for them. They go in the roll after the tools that shape.
3. A wardrobe across outfits, with shared garments (I18).
4. Pen and fingers: moving and enlarging the sheet with two fingers, undo and redo by tapping, a redo button, left hand (I2, I4, I7).
5. The pattern sheet shows the garment's edge, and the sheet after it its cut pieces, to look at. Working on a piece, parts and prints come after (I11, I12).
6. Layers that sit right: where an outer garment covers an inner one, the inner one is held close to the body there, so a top is tucked under a skirt and a skirt lies flat under a top. See *Cloth over cloth*.
7. Pins put in and taken out with the Pins tool, and moved with the keys (P21).

## Tests

| Question | How it is tried | Where it stands |
|---|---|---|
| Is it fast enough, and does the pen feel right, on the real tablet? | Use the sketchbook on an iPad with a pencil | Tried, works well |
| Does moving between outfit, garment, part and print feel natural? | A clickable page with one dress | Tried, works. Dressing and drawing need to be further apart |
| Can a finger hold while the pen draws, on the real tablet? | The practice sheet in the guide | Made, waiting to be tried |
| Does cleaning the pencil edge make the cloth satisfying? | Four sketched garments sewn both ways | Made. A little calmer, but wobbly sides, torn hems and holes remain. Not enough by itself |
| Does a real pattern, fitted to the drawing, make the cloth satisfying? | Four drawn dresses: a FreeSewing bodice and six gores each, beside the same dress sewn from the pencil edge | Yes. Agreed, and now in the sketchbook |
| Does a drawing land right if the figure stands like the notebook's, and can it still be cut from a pattern? | Three photographed dresses: the figure takes the pose of the dots on the photo | Yes to both. Agreed, and now in the sketchbook |

## Notes

### Finding your way

Mocked up in the style guide (*Finding your way*, rules I39 to I45, parts P25 and P26), and waiting for review. Nothing of it is in the sketchbook except the way on and the piles.

- **Where you are.** The tag names the sheet: Dress 1, pattern.
- **The way you came.** A stitched line at the head of the table with a tag for every sheet you went through, as you really went. Tap an earlier tag to go back there (owner, 2026-12-27: "lets try to show our actual path").
- **Back.** A paper label at the foot of the sheet, on the left, that names the sheet you had before: one step along the same trail.
- **What could come next.** Empty outlines in the piles for a tracing and a pattern that are not there so far, and in the notebook for a new outfit.
- **The notebook.** Where you start: every outfit as a small sheet. It lies first in the piles, shut, so it can always be reached. Only the open outfit's sheets lie in the piles.
- **The outfit page.** The figure, dressed from the wardrobe: every garment with a pattern, from any outfit, put on and taken off with a tap. This is the dress-up page (owner, 2026-12-27: "a dressup page that allows us to manage outfits and garments ... a way to browse our outfits. This was the original notebook").

What building it takes, once agreed:

0. Saved work changes shape (B7, a new `VERSION`): an outfit becomes a thing of its own with a name, its sketch sheets and the garments it wears in order. Today an outfit is the name of a sketch, and `worn` is a mark on the garment for the whole notebook. Old notebooks open as one outfit per sketch, wearing what was worn.
1. A trail of where you were (place, sheet, garment, try, side, tool), as a small tested part of the core. `go`, `turn`, `open` and `toPattern` in `table.svelte.ts` all move through it, and `back` pops it.
2. Undo steps kept for each sheet. They are forgotten on every move now, which breaks "moving loses nothing".
3. The trail at the head of the table, the outlines in the piles (a tap takes the next step, or says what comes first), and the label at the foot.
3a. The notebook page and the wardrobe beside the figure, both a shelf of tiles. The piles show the open outfit only.
4. The walk-through check learns Back, and the phone layout needs room at the foot for two labels.

Settled: a garment can be mixed and matched in any outfit once it is cut (owner, 2026-12-27). Open: Whether the notebook page should also be the first thing a new notebook shows, before any sketch. Where a sheet's pose and a photo sit, now that a sketch belongs to an outfit.

### Parts drawn on a sheet of their own

A posed sketch shows a sleeve, but cannot be measured for one: the arm is bent, and half of it is hidden. So the sleeve is drawn again, where it can be: on a sheet of its own in the pattern, with the dummy's arm held straight out and the sheet showing just the arm. What is drawn there is how long the sleeve is and how wide along its length, which is exactly what the cutter needs (`Sleeve.end` and `Sleeve.half` in `core/sleeve.ts`), so nothing has to be guessed from a pose.

- Feasible with what is there: a pose for the dummy is a turn of its arm bones, the sheet already shows only part of the page for a pattern, and thread and pins hold any outline.
- New to design: a pattern with several sheets (body, sleeve, later collar or cuff), how they lie in the piles, and that the two sleeves are one sheet unless they are parted.
- The same for looking: the sketch laid beside the pattern, to draw from by eye, without going back to the drawing table. It is a picture beside the sheet, so it costs little. Where it lies on a tablet, next to the figure, is the open question.
- Details work the same way: sketched on the part's sheet, then joined to the garment. See *Filling a drawing*.

### Other notebooks: cloth and prints

Making a cloth or a print is drawing, but not drawing a garment, so it wants a place of its own: a pad of swatch cloth beside the pads of paper, where one sheet is one repeat of a print. A print made there shows up among the prints of every pattern. Before it is built it needs its flow drawn in the guide: how you get there from a pattern, and back.

Painting straight onto the garment on the figure was liked in the screen before this one. It is a third place for the same thing: a print made for one garment, where it falls. It comes back with paint on cloth (I21).

### The pieces of a pattern

Built: a second sheet after the pattern, **Pieces**, in the piles. It lays every cut piece flat, by name and as large as its cloth (`core/pieces.ts` lays out what `tailor` already cut), with the figure beside it. It is an extra step: the way on from the pattern is still See it worn.

Built: **a piece's own cloth, dye and print** (owner, 2026-12-27: "A piece is just an override of a setting set at a garment level"). Tap a piece on the sheet and the slip shows the same Dye, Cloth and Print as the pattern, and As the garment. The garment says what it is made of (`made`), and `pieces` holds only the pieces that differ and only what differs; `madeOf` in `core/cloth.ts` puts the two together. Every piece has a key that a change to the edge does not change (`bodice.front`, `skirt.side-front.r`, `sleeve.l`). A piece and its twin are made alike (owner, 2026-12-28): the sheet writes `skirt.side-front` for both. Saved work is version 8.

What is left of it:

- **A piece's own cloth in the fall.** Its cloth changes its surface and shine, and the garment's cloth still decides how all of it falls: the solver takes one cloth for a garment. Weight is already shared out point by point, and each thread's length is already set one by one, so its give can be set the same way from the piece it lies in. How lively the cloth is, and how it rubs, are one number for a garment. This wants a **Test** first (a denim bodice on a chiffon skirt).
- Telling twins apart. Saved work can hold it (`skirt.side-front.l`); nothing on the screen writes it.
- The sheet shows a piece's dye and not its print. The pattern sheet and the pile picture of the figure show the garment's dye alone.
- An entry for a piece the pattern does not have now (sleeves taken away) is kept, and comes back with the piece.

What follows is a plan, not agreed work: nothing of it is built (owner, 2026-12-27: "guess the cuts from the drawing if it uses different colors or draws the lines as panels"; 2026-12-28: "Let's add it later. Simple first").

#### Cuts of your own

Today the kind decides the pieces: a bodice front and back, six gores, a sleeve for each arm, four legs. A cut of your own is a line added to the pattern:

```
Cut
└─ seams?  Seam[]     Seam = { id, side: 'front' | 'back', line: [[x, y]] }     metres on the body, like the edge
```

- A seam line parts every piece it crosses in two. The two halves are pieces like any other, each with a key made of the piece it came from, the seam's id and which side of it (`skirt.front/s3.a`), so an override survives the line being moved.
- The cloth is still sewn as one. The line is added to the flat piece before it is filled with threads, so threads run along it and the two sides can differ cleanly. Nothing is unpicked and nothing new is simulated: this is the "area, not a seam" of *Parts and prints*, given a place in saved work.
- Shaping at a seam (a dart, flare let in) is more than this and stays a note.
- Drawn with the edge tool on the pattern sheet, from edge to edge.

The hard part is laying a line drawn on the figure onto the flat piece: a piece knows where a flat point goes on the body, and not the way back. Small for a skirt gore, less sure for a bodice.

#### Guessing from the drawing

The tracing a pattern is cut from keeps its pencil and colour on both sides, on the same figure as the pattern. Two guesses, the first much cheaper:

1. **Which piece is which colour.** For each piece, look up the drawing's colour where the piece lies on the page. An orange top drawn over a green skirt in one dress gives an orange bodice and green gores, with the pieces the kind already cuts. Needs only the pieces' own dye, which is built. The dividing line is then the pattern's waist, not the drawn one.
2. **Where the cuts are.** A border between two large flat areas of colour, or a pen line that runs from edge to edge inside the garment, is offered as a seam line, with the colours either side as the two pieces' dyes. `separate` and `findRegions` already find clean areas in a drawing. Needs *Cuts of your own*.

Either guess is **offered, not done**: chalk lines and colours on the pattern sheet with one button to take them, since shading, a drawn print or a fold line will sometimes read as a panel. Taking them never changes the tracing (I16).

Open: when the guess is offered: once, when the pattern is first cut, or whenever asked for on the Pieces sheet.

### An assistant at the table

Built, without a way in from outside (owner, 2026-12-28: "in memory data structure that will allow agentic assistance"): commands as plain data in core, and the screen's own changes through them; a revision and a log of who changed what; the notebook as plain data to read; and a door that answers an assistant's MCP messages (thirteen tools: four reads, nine commands). Tried by hand in a browser: an assistant's side read the notebook, cut a pattern, dyed pieces, moved the hem, was refused in words, and Undo took its change back.

Left:

- **The way in.** The relay at `relay.semanticops.com` answered a page it does not know with `key_required`, and registering asks for a name, an email and the terms: the owner's to do. srs-web sends no key, so its addresses must be known to the relay. Until the notebook's address is known there, or it has a key and a way to send it, no assistant can reach an open notebook. The relay's own code is public (`the-greenman/browser-executor-relay`) and could run beside the sketchbook on Cloudflare instead.
- **The relay's client** is four files in srs-web. Copying them into this open repository, or sharing them as a package, is the owner's call.
- A drawer on the screen to connect an assistant. It needs the two above.
- A pin dragged by hand and a pen stroke are logged as "by hand", not as commands.
- Offers (a list of commands shown and not done), for guesses nobody asked for.
- The log is not saved, and nothing on the screen shows it.
- Pictures for the assistant are small (200 by 300 for a sheet).

The plan as it was written:

**How srs-web does it**, read from `srs-web/src/lib/mcp` and `srs-rust/crates/srs-mcp-core`. The page holds its document in memory and answers the assistant itself: one function, `handle(text) → text`, takes an MCP message and gives the reply. A relay passes messages between the assistant and the open tab and knows nothing of what they mean. The relay's four client files (505 lines) import only each other, so they would serve a page that is not SRS. What that page must bring is its own tools, its own checks, a count of changes, and what the assistant is told first.

**What the notebook has, and what it lacks.** The book is already a value and every change is a function that returns a new book (B6). Four things are missing:

```
Notebook, in memory
├─ book        Book        the value, as now
├─ revision    number      goes up with every change
├─ log[]       Entry       { revision, by: you | assistant, command, was: Book }    undo is an entry's `was`
└─ offers[]    Offer       { id, by, says, commands[] }                             shown, not done; taken or left
Command = { do: 'dress-piece', garment, piece, colour }     plain data, with its target spelled out
```

1. **Commands.** A change is a method on the screen's state today, and some read what is on screen (`this.now`, the chosen piece). An assistant has no screen. So every change becomes a command: a name, its target and values as plain data. One table in core says for each what it needs, checks it against the book and refuses in words, and applies it. The screen fills in the target from what is in front of you and runs the same command. Changes that carry pixels (a pen stroke) stay yours alone.
2. **The log.** Each command done is kept with who did it and the book before it. Undo walks the log. The assistant asks what changed since a revision, and you see what it did. This is also *A garment's own history*.
3. **The reading.** The book holds pixels, and what the screen works out is kept nowhere. The assistant reads plain data: sheets, outfits, garments, tries, patterns, what each is made of; a pattern's pieces by key, name and size; the figure's own measures in metres, so that a number for a pin means something. And small pictures: a sheet, a tracing, the flat pieces, the dressed figure front and back.
4. **Offers.** A list of commands under one title, shown in chalk and not done. Take it and it is done as one undo step; leave it and it is gone. The same thing carries *Guessing from the drawing*: the guess is an offer, whoever makes it.

What is on screen (the place, the tool, the chosen piece) stays out of the notebook, as now.

**The door to the assistant** is two adapters: one that answers MCP messages from the command table and the reading, and the relay's client files. From srs-web's own lessons (srs-rust ADR-037, srs-web ADR-028 and 031): few tools (about a dozen), every read through one `read` tool, refusals as words the assistant can read, a `changes` tool since nothing is pushed to it, a first text that says where to start, and anything that waits for a person returns at once and is confirmed on screen.

**Kept in SRS instead?** The notebook could be an SRS repository in the page, and the SRS tools would then serve it as they are. Not now: those tools know records and relations, not how to cut a pattern; an edge and its pixels are not what SRS holds well; and the sketchbook is to stand alone. What fits later is a way out and in: outfits as containers, garments as records, "cut from" and "worn in" as relations, through `BookStore` or an export.

In order:

1. The guide: what an assistant may do. It reads, it offers, it never touches a sketch, and what it does can always be undone and seen.
2. Commands in core, and the screen through them. No change to what is seen.
3. The log and the revision.
4. The reading.
5. Offers, on the screen.
6. A **Test**: a page that answers one made-up tool through the relay, to learn whether the relay takes a page that is not srs-web.
7. The two adapters, and a drawer to connect an assistant.

Steps 2 to 5 are worth having without any assistant: a history, and a place for guesses.

Settled (owner, 2026-12-28):

- The notebook may use the relay at `relay.semanticops.com`.
- An assistant does the changes it has been asked to do. It need not offer them first. Offers stay for guesses nobody asked for.
- The notebook does not need to be SRS.

Still to learn: the relay's limits as its README gives them (not checked here) are 700 KiB a message, 30 seconds a call, one open tab a channel. Pictures must be small.

### Pins and curves

Pins can be moved, not yet put in or taken out. Handles that bend a curve are left out on purpose (I34): drawing a stretch again does that job. If drawing again proves too touchy on a tablet, handles could be something a pin shows only when asked.

### Slits

A slit is a seam left open from the hem up. From the front a side seam is the edge of the drawing, so a side slit cannot be drawn: it is said on the pattern, with a pin of its own kind on the side of the thread. The seam is open from that pin down to the hem; slide it to change the height, take it out to close the seam. A slit anywhere else (centre front, off to one side) is a snip with the scissors, and waits for them. The two edges of a slit will not feel each other; a wrap that overlaps belongs with *Cloth over cloth*.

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

### Sharing garments

**Decided:** a garment is shared. Change it and it changes in every outfit that wears it, unless a copy is asked for (I18). The four places are built with each garment belonging to one outfit; sharing comes with the wardrobe.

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
