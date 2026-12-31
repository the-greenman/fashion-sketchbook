# Plan

Three kinds of thing, kept apart:

- **To build**: agreed, and goes into the sketchbook.
- **Tests**: built apart from the sketchbook (under `lab/`) to answer one question, then thrown away. Nothing moves from a test into the sketchbook until it has been tried and agreed.
- **Notes**: worth remembering. Nobody is working on them.

What the sketchbook does today is in the [README](../README.md), and how it is made in [architecture](architecture.md). How it should look and behave is the guide (`styleguide.html`, rules in `src/app/guide.ts`): each rule says where it stands and what differs today, so the guide is also the list of what is left. Counted again on 2026-12-30, of the guide's 93 rules (its parts are not counted here) 41 are as the guide says, 45 partly, 3 are not built, 4 wait for a test. Not built: tools on your other side (I7), offers in chalk (I60), hair and shoes (I63). Waiting for a test: the holding finger (I5), the mark before the pen lands (I8), the board (I55), drawings under the tracing (I56).

## Who it is for

The owner, 2026-12-29: "Our goal with this tool is not to produce a 100% working pattern straight off. It's about education and learning what the journey is like. So someone with no experience (a 10 year old) should be able to take their drawings all the way to a model, and not give up because of too many options along the way."

And the same day: "The real goal is to be able to have someone interested in fashion take their drawings and learn what's involved in making them real. It starts with seeing a model wear their clothes. Then they get into what the different parts are and learn how the pattern pieces constitute the garment. Then one day, they can print their pattern and try sewing. And the idea becomes real."

And where it is hardest: "I think the most complex step happens when we can't quite guess the parts of a sketch. If we can't tell where a top ends and a skirt begins someone just playing may get confused about what to do."

So there are steps, and each is worth having if somebody goes no further. What is built belongs to one of them, and is met there and not before:

| | Step | What they learn | Where it stands |
|---|---|---|---|
| 1 | **See it worn** | My drawing can be a garment | Built: five taps from the example's sketch, and what can be changed lies one closed line down (I75, I77). To be tried by a child |
| 2 | **See what it is made of** | Which piece is which part, and what is sewn to what | Well begun. After cutting, the pieces lie flat with their names, and each can have a cloth, dye or print of its own, which the figure then wears. Tapped, a piece lights up on the figure, and the other way round. An edge shows what it is sewn to with Pins in hand. *Watch it being sewn* shows the pieces go to the body and become the garment (I76). Tapped, a piece also has a number at each seam, and the edge it meets has the same (I78) |
| 3 | **Change it and see** | Why a piece has its shape | Edges, seams, sleeves, collars, cuffs, bands, measurements (I74): built. To be tried on the iPad, and by a child |
| 4 | **Print it and sew it** | It becomes real | Begun 2026-12-30: *Print the pattern* on the sheet of pieces gives a PDF at life size, with cloth to spare, notches, the numbers of the screen, and how it is sewn step by step (I79). Nobody has printed or sewn one. Openings, facings, pockets and a collar that lies down are part of the pattern. Left before one can be relied on: trousers that are less loose |

This comes before everything below. A thing that makes a pattern better and the way harder is not built, or is put where only those who look for it find it. The guide has it as I75.

## Where it is going

The owner's direction, 2026-12-28. It replaces the order this plan had before.

1. **The sketchbook becomes a demonstration of SRS**, with rich media and another way of working than text. It is this app, not a second one. A notebook at rest is a repository, an outfit a container, and garments, sketches and patterns are records. The app itself does not think in SRS (see "For others to read").
2. **Designing is many drawings, not one.** Several angles, close-ups, many variations, on a board without an edge. Parts are then traced one by one, with the drawings moved about under the tracing paper.
3. **The cut pattern is the centre of the work.** The library of parts is cut pieces, not shapes of pins.
4. **Data and code are apart.** Garments are data, read by one library reader.
5. **You and an assistant can point at the same thing**, and help comes as an offer you take or leave.
6. **What is meant is kept with the work**: the vision, the questions, what was decided and why, by whom, and where each thing came from.
7. **Paper is a way in.** Draw in a notebook, take a photo, go on here.
8. **An iPad with a pen and a finger is what it is made for** (B19).
9. **Architecture is written down and kept true** (B18), and every change to a screen goes through the guide first (B10), which lists its pictures too (S12).

How each is meant to work is in [architecture](architecture.md#where-this-is-going). What a person sees of it is in the guide: I55 to I65.

## Where it stands

Built and on the screen:

- **The notebook**: open at its outfits; the four places (sketch, tracing, pattern, figure) and the Pieces sheet; a line that says where you are, the way back, the sheets that could come next; the wardrobe, from which any outfit wears any cut garment; the basket for what is thrown away; undo that stays with its sheet.
- **Getting a drawing in**: sketching on a posed figure with pen, crayon and eraser; a photo lifted onto a sheet; a garment picked out of a sketch and traced.
- **The edge**: a taut thread held by pins. Pins are moved, put in, made corners and taken out, with a tap, a drag or a hold; a stretch is drawn again with the Edge tool; both sides alike or let go.
- **Only the page**: two fingers give any sheet the whole table; the tool's slip stays beside it, made small, and on the mat the figure stays in a corner.
- **Shapes from a drawer**: eight necklines and five hems put on the garment's own edge; nine sleeves (lengths, flares, puff, bishop) chosen on the pattern, both alike. Five ways to cut a hem: sawtooth, scallop, wave, shark tooth, tabs.
- **Standard elements** (makings): each kind of garment has its own, by side. Said on the slip, marked on the sheet, kept on the garment. Cut into the cloth: an open front, a slit, a vent. Sewn on to the figure: buttons, zips, flies, bands, darts, pleats, panel lines.
- **Patterns**: dresses, tops, skirts and trousers, with sleeves; seams of your own cut with the scissors; the edges of cut pieces moved by hand; hems cut in teeth, scallops and waves; gathering (a seam is as long as its shorter side).
- **Cloth**: cloth, dye and print for a garment and for a piece; paint on the flat pieces; prints of your own, and prints put on once or all round; what goes over what.
- **Out**: a picture and a 3D file; the notebook kept in the browser and saved as one SRS file, cut pieces and all; a shelf of notebooks; an assistant through the relay, which can do every change that carries no drawing.

Built underneath: the three seams of [architecture](architecture.md#three-seams). The pattern engine is behind `Cutter`, the open notebook is a `Session` with no screen, and the assistant's tools are decided in the core and written down. Saved work is version 25. What there is to make is data in `src/library`: a new kind of garment is one entry that names its blocks, its makings and its shelves of shapes.

**Tried by the owner on the iPad, 2026-12-29, and working**: the taut thread, tapping and moving pins, the slip that comes up when a pin is held (I72), and the page pulled larger on the paper and the tracing (I50).

**Also built on 2026-12-30**: a pattern printed at life size with how it is sewn, openings, facings, pockets and a collar that lies down (stage 6); a recorded walk, in finer cloth where there is WebGPU; the sketchbook at https://sketchbook.the-greenman.net; a notebook file opened from *In and out*. Apart from the app, `show/` films a notebook as a fashion show.

**Not yet tried on the iPad** is one list, under *What only a person can find out*.

**On the Home Screen (I80)**: built 2026-12-30, and tried only in Chromium made to look like an iPad. To try on the iPad: Share, then Add to Home Screen; open it with the internet and wait until *In and out* says it opens without; airplane mode; then open it again, draw, cut, walk, save the notebook to Files, and open that file. Look also at whether anything lies under the clock or the bar at the foot. What fails there is what an App Store version would have to solve; that one is not decided.

## Next, in order

Each stage leaves an app that works. Standing rule: the guide first (B10), then the style guide's part, then the screen; interactions alike on every sheet and device (I53). A stage is finished when it has been tried on the iPad with pen and finger (B19); until the owner has done so, it is written here as built and not tried.

### What comes first now

Reviewed 2026-12-30, after the way from a drawing to a printed pattern was built from end to end. What is worth most now is no longer another part of a garment. It is that the beginning feels right, and that what is there holds up in somebody's hands. In this order, unless the owner says otherwise:

| | What | Why it is worth it | Waits for |
|---|---|---|---|
| 1 | **A sketchbook while you sketch** (below) | Everybody begins here. **Built** 2026-12-30 | the iPad |
| 2 | **What is there, tried by people** (below) | Three of the four steps of *Who it is for* have never been tried by the person they are for | a person |
| 3 | **A photo of a paper notebook becomes pages** (stage 5, items 1 to 3): the page found and laid flat, each figure a page. **Built** 2026-12-30. Since 2026-12-31 a printed figure is asked for once, and the photo is kept | It is how the owner draws, and pages from paper belong in the same book as pages drawn here | the owner's next photos |
| 4 | **Trousers that fit on paper**, and the finer cloth's neck: a round one is pulled towards a V, and a collar's edge comes through (stage 6, item 8, and *Cut to other measurements*, item 8) | The first is the last thing known to be wrong with a printed pattern. The second is what somebody sees each time she walks | nothing |
| 5 | **Hair and shoes** (*Later: hair and shoes*) | The figure looks like somebody, and shoes are in nearly every drawing on paper. Fun, and teaches little | nothing, but each model's licence |
| 6 | **The board** (stage 4), and chalk (stage 3) | A perhaps: pages pulled out of the book and laid side by side on the table | the book being used, then tests H, I, L and N |

Small, and done when somebody is near them: the three issues on GitHub (a sewn seam reported as not sewn; lines that do not start; a flat-coloured garment on a photo that cannot be tapped after a cut); a way to throw a notebook away and to empty the basket; saying in the app that it can be put on the Home Screen.

**Left out for now** (owner, 2026-12-30: "lets leave the team version out for now. That's handy but abstract. We can actually build that outside of srs. It's agent work"): the team's notebook, with a house style and an assistant asked whether an outfit follows it.

**Not now**, because each makes a pattern richer and nobody has missed it: a shirt collar, a hood, pockets moved by hand, versions of a pattern side by side, panel lines and darts that are truly cut, shelves for cuffs and collars, paint on the figure itself, garments that push each other, sync between devices.

#### A sketchbook while you sketch

The owner, 2026-12-30: "When we have a blank sketch, we should probably not start on the empty 3d model. We just want to be able to sketch. We probably want the sketchbook to feel like a sketchbook, while we are sketching. We would want to move through the pages of the book, but once we are working on an actual outfit, then the 3d model is a good centre".

And after the plan for it: "yes, we want to keep the figure. They are essential. We may also want to start with different versions of the poses. The current pose switch is a bit hidden. A book is handy... if we can have multiple pages for a single outfit. The endless board is a perhaps version where we pull pages out and lay them on the table. But the book is just feedback on the current iteration."

So there are two centres: **the page** while drawing, **the figure** once there is something to wear. What separates them is the first garment that is cut (`begun` in `core/book.ts`).

**Built** 2026-12-30 (I81, I28, I44; P35), and tried only in a desktop browser at three sizes:

1. An outfit with nothing cut opens at its first page, and any other at its figure.
2. Every sketch is a page, outfit after outfit, each with all its pages. The corners of the sheet turn to the page before and the next. After the last one there is always a new page, for a new outfit, and never two empty ones.
3. While nothing is traced, no outlines and no figure lie beside the page. *Trace a garment* comes when something is drawn.
4. The poses lie open beside an empty page. Beside a drawn one they are one line down, *One more page*, and each gives the same outfit a page that stands so. Three poses are new: a leg out, the arms out, one arm up.
5. The notebook opens where it was left, on this device. Its own page says how many pages an outfit has.

Left, once it has been used on the iPad:

- **Whether the book feels like one**: the corners under a drawing hand, the turning, and whether a finger should turn a page once a pen has been used.
- **Which other poses**: walking, half turned, from behind. The last two need a figure seen from another side (I62), and a garment traced from them is only part of one.
- **Moving a page**: to another place, or to another outfit. Today a page belongs to the outfit it was begun for.
- **Pages pulled out and laid on the table**: a perhaps, and what is now left of the board (stage 4).

#### What only a person can find out

- **A child of about ten**, from an empty page to the figure walking, with nobody helping. Drawings by a real child are also what picking a garment out has never been tried on. Known to be hard: a coat over a dress, and a figure drawn with hair and shoes in one colour.
- **A skirt, printed and sewn** (stage 6, item 8.1).
- **On the iPad**, with pen and finger: whether drawings stay; whether every pen line starts (if not, turn Scribble off once under Apple Pencil, to know whether it is that); undo and redo with two and three fingers; the finer cloth, with `?cloth` in the address; opening a notebook file; the Home Screen (above); pins on cut edges, seams and prints (I72); the tool's small slip (I73); the pattern and the pieces with the table to themselves; shapes, sleeves, makings, waistband, cuff and collars; closer trousers, and trousers drawn with one line; measurements.
- **The book**, on the iPad: turning pages by the corner, starting in another pose, more pages for one outfit.
- **On the trials page**: the board, drawings under the tracing, the chalk (tests H, I, L, N).

#### Done since the review of 2026-12-29

Only the page on every sheet (I50, I72, I73); redo (I4); a pin let go from its twin (I51); a waistband, a cuff, a stand collar and a collar that lies down as true pieces; the quieter way to the model (I75, I77), picking a garment out (I31) and trousers with one line; the pieces shown on the figure and sewn before your eyes (I76); measurements that can be changed (I74). What was left of each stands above or under its stage. One rule came out of it for whatever is built from here on (owner, 2026-12-29: "We don't need to remove options. We just need sensible defaults and a way to reach detail that is consistent in the UI and ux"): nothing is taken away, it is set to something that works and lies one closed line down; and somebody is only asked what nobody else can know.

### Stage 1. Data apart from code

**Built** (2026-12-28). `src/library` and its one reader (B17); 224 results of the engine, the marks and the lists were the same before and after. The guide has the new rules and a list of its pictures.

### Stage 2. The notebook is an SRS repository

First, because every later stage adds something to keep, and it should be a type once and not a saved shape now and a type later.

1. **The types.** **Built** (2026-12-28): `src/adapters/srs/notebook.srspkg.json`, an SRS package with a sentence on every type and field.
2. **The store.** **Built**: `adapters/srs/store.ts` behind `BookStore`. It writes only what changed; after a dye is changed, one record differs. What another SRS tool adds stays. Tested with everything a notebook can hold, the basket too.
3. **Drawings as attached files.** **Built.** The engine does not hold them in memory.
4. **In the browser.** **Built, beside the store there is**: the engine is fetched the first time it is asked for, and follows every save from then on. Whether a notebook is also opened from SRS is a question of speed and safety (Test J), not of design: the app sees a `BookStore` either way.
5. **Out.** **Built**: *Save the whole notebook*, in the drawer In and out, gives one `.srs` file. Checked with SRS's own command line: no errors.
6. **In.** **Built**: *Open a notebook file* in the drawer In and out, beside *Save the whole notebook*, and on the notebook's own page, where a shelf holds every notebook in this browser (I65). A file is always a new notebook. SRS can also join two copies of one (`merge_preview`, `merge_apply`), which is what working on two iPads needs: a later step.
7. **Who made it.** **Built**: what an assistant makes is signed as it is made.
8. **Where it came from.** **Built**: `derived-from`, from tracing to sketch and from pattern to tracing.
9. **Old notebooks** need nothing: they are opened as before and written across.
10. **Seen**. **Built** (2026-12-28): the drawer *Records* shows the record behind the sheet in front of you (I66), and goes from one to the next. The first card came after 1.8 s in a desktop browser with everything saved, and after 5 s straight after cutting a pattern: it waits for the drawings to be saved first. Saving drawings side by side, and not one after another, would shorten that.

Found on the way, to take back to SRS: a list of attachments leaves out those whose bytes are not loaded, though their notes are there; attention stops at a field.

Done when a notebook made today opens from SRS with nothing lost, `validate` finds no errors, and the walk-through passes at three sizes.

### Stage 3. Pointing at the same thing

From the owner, 2026-12-28, learned from working with agents: both must be able to point. "Is this going to work?" "Help me design a detailed sawtooth edge for this cut." "Make a repeating pattern of water for this fabric." And the other way: "this pin could be adjusted to make the flow work." The guide has it as I59 and I60. Items 1 and 2 do not need SRS and may be built before stage 2 is finished.

1. **What is in front of you, told to an assistant**. **Built** (2026-12-28): `core/focus.ts` and the tool `looking_at`, which tells the sheet, its side, and the chosen pin, piece or seam. The Assistant drawer says that it can see this. Not yet tried with a real assistant through the relay. The first step to "is this going to work?".
2. **An assistant points**. **Built with a note** (2026-12-28): a note on a pin or a piece puts a ring there, a slip says what it wrote, and *Show me* goes there. Left: a mark in the piles when it is on another sheet, and pointing without leaving a note, which comes with the chalk.
3. **You point**: the chalk in the roll. Test L first.
4. **Notes on anything** (I64). From the owner, 2026-12-28: "I may try to explain a vision for a garment in early stages, and then talk through an effect I may be trying to achieve. SRS allows us to hold the depth that enables agents and others to work with us."
   1. A note on an outfit, a sketch, a garment, a piece or a pin. **Built** (2026-12-28): the fold *Notes* on every slip that is about a thing. Left: on a seam, a stretch of an edge or a place on a drawing, by the same `Spot` that chalk uses.
   2. An assistant reads what is wanted before it advises, and may answer a question or leave a note of its own, with its name on it. **Built**. Not yet tried with a real assistant through the relay.
   3. A note given a kind: what is wanted, a question, a decision and why. **Built**.
   4. **Spoken**: the iPad's own dictation works in any field that takes words, and is enough to begin with. Keeping the recording beside its words is a test: a long talk is what says most, and is personal, so it stays on the device.
5. **Offers**: commands in chalk, tried on by the figure, taken or left. This takes the place of the offers in *The assistant* further down.
6. **Edges and prints made as data**.
   1. A print as one repeat of flat shapes and lines (I67). **Built** (2026-12-28): the five prints of the library are data, a notebook has prints of its own, and an assistant can make one (`new_print`, `change_print`, `read_print`). Tried with a print of water made by a script, and with flames made by a real assistant. Left: drawing the square by hand, and a print of your own in the next notebook (stage 7).
   2. An edge finish (sawtooth, scallop, wave) as one repeat along an edge. **Built** for hems (I68): five in the library, one of its own by an assistant (`edge_hem`), a record of its own in SRS. Left: sleeves, necklines and seams, and drawing the repeat by hand.
   3. **A picture placed on a garment**: artwork at a place and a size, once and not repeated, running on across the seams. From the first outfit an assistant made (see below): flames rising from the hems could only be had by cutting the coat, the skirt and the sleeves into bands and giving each band a print one repeat high. Seams that are there only to hold a picture are wrong on a pattern to sew from. **Built** (I70, P31): `place_print`, `move_print`, `take_off_print`, the same on the pattern's sheet by hand, and a record of its own. One put on *all round* follows the cloth: whole ones, as many as there is room for, round the body and each sleeve or leg. Left: one on the front that wraps round the side in the same way, one that is higher than it is wide, and a photo or a drawing put on. A sleeve from the library takes a picture too, at the place where the arm hangs. **To try it on:** the flames of that first outfit without the extra seams; the notebook is with the owner.
7. **What an assistant needs to judge**: how a garment hangs, told in words and numbers (where it strains, where it stands off the body, which seams do not fit), beside the pictures it can already ask for. Without it, "is this going to work?" gets a guess. **Built** (2026-12-28): the tool `try_on` (`core/hang.ts`) hangs one garment by itself and measures it. Left: over other garments, walking, whether a strap stays up (the solver's arms stop no cloth without sleeves), and pictures of the figure beside the numbers. Not yet tried with a real assistant.

   Found on the way: the front of the bodice was drafted 40 cm from shoulder to waist, and a tape on the figure says 43. Corrected to 42.6. Also: on the walking figure every point of a bodice is held within 1.5 to 3 cm of where it was put, so what you see there does not show whether a top fits. `try_on` does.

Every later stage adds what can be pointed at: a drawing on the board, a piece's edge.

### Stage 4. The board, and drawings under the tracing

A perhaps since 2026-12-30: pages of the book pulled out and laid on the table (*A sketchbook while you sketch*). Tests H and I first, then the guide's I55 and I56 as far as they hold up.

1. Drawings under a tracing that can be moved, turned and enlarged. This is the smaller half, works with the sketches there are, and is useful alone.
2. An outfit's board in place of its row of sketches: many drawings, any size, with or without the figure.
3. **Done**: only the page (I50), on every sheet, by one piece of code (`Laid` in `app/pull.svelte.ts`). The sheet itself grows, the table slides away, and on the mat the figure stays in a corner. The board will use the same.
4. A sketch of today is a drawing on the board, lying on the figure.

### Stage 5. From paper

The first idea of the sketchbook, never tried on real pages until 2026-12-28: work on paper, take a photo, go on here. The guide has it as I61 and I62. Items 1 to 3 no longer wait for the board: a page from paper is a page of the book.

**What nine photos of the owner's notebook showed** (Pixel 7, by hand, on a table; put through the app as it is):

| | Today |
|---|---|
| Speed | a photo is open and read in about a third of a second on a desktop |
| Garments found | most, with their colours. Missed: a full blue dress, most likely joined to the table through the fold of the book |
| Taken for drawings | the table (8 of 9), fingers, the edge of the next page |
| Hair, hats, hands | part of the garment when they touch it |
| The figure | always straight, stood by hand; on the paper nearly every one has a hand on the hip, a turned body or a leg out |
| Two figures to a page | one can be lifted at a time |
| Edges | smeared sideways by several millimetres, where colour is let run past the outline |

The table is how it was. Since 2026-12-30, on the same nine photos: the page is found on all nine, all sixteen drawings are found and nothing else is, the two printed figures nobody drew on are left alone, and it takes about a second on a desktop.

1. ~~**Find the page** and lay it flat~~: its edges, the fold, the slant, the light. **Built** (`core/page.ts`, `tests/page.test.ts` with a made-up photo).
2. ~~**Each figure its own drawing**~~, a page each. **Built**: each begins an outfit, and stands in a pose that is said with one tap. The whole page is kept beside them (2026-12-31): a closed line, *On paper*, on each page that came from it, and a `paper-page` record in the store.
3. ~~**The edges**~~: a drawing is lifted as drawn, and nothing is smeared. **Built.** Hair and hats are left behind when a dress is tapped. Left: long hair over the shoulders.
4. ~~**Knowing the printed figure**~~ (Test M). **Built** 2026-12-31, and not as a library: the notebook remembers each figure once somebody has said how it stands (`core/known.ts`), so it works for any paper notebook, and no publisher's drawings are in the public code. On the nine photos seven figures come back. Four are known again, at ten sizes of photo from 1300 to 2600 pixels, and none is taken for another. The other three are nearly all under crayon, and are asked for as before. The rule was set on these same photos, so photos of other pages are the real test. How it came to this. Tried first with our own seven poses laid over the pale lines, both ways round: right for half of them at best, so it is not used. What it taught: the pale lines themselves come out clean on all nine photos, even beside dark crayon, and our figure is built too differently from the printed ones. So the printed figures have to be the library, not our poses.
5. **The same figures to draw on here** (I62): poses half turned and from behind, as pale lines.
6. **Traced in its pose**: the trace on the straight figure, the drawing moved or bent under it. A figure half turned or from behind gives a garment only in part, and says so.
7. **Taking the photo from here**: the iPad's camera opened from the drawer. Until then, a photo from the library works.

The nine photos are private. They stay in `input/`, which git ignores, and a test that uses them is skipped where they are not. For the repository a page is needed that may be shown to anyone.

### Stage 6. The pattern is its pieces

1. `Pattern`, `Piece`, `Edge` and `Seam` as plain values in the core, and `sew` fed from them.
2. The four drafters write a `Pattern`. The same garments must come out as before: the comparison of stage 1 is run again.
3. The blocks become entries of the library like any other, and the two exceptions in `tests/layers.test.ts` go. One file reads them now (`core/blocks.ts`).
4. **More than one piece for an edge** (`core/band.ts`: a straight piece sewn to the free edge of a garment that is already sewn, so it fits whatever was changed; **built** for a waistband, a cuff, a stand collar and a collar that lies down, which are entries of the library): a cuff, a waistband, a collar, a flounce, each an entry in the library with the edge it asks for (I58).
5. **Pieces changed by hand** on the mat, with the edge sewn to them shown to fit or not (I57). Test K says yes. The engine can do it (`core/alter.ts`), and the moves are kept with the pattern, in SRS too, and made by the command `move_edge`, by an assistant or with Pins on the sheet of pieces (I69, P30). Left: the waist seam, which its darts divide; the seams of one's own; paint that keeps its size when a piece grows.
6. Versions of a pattern, side by side.
7. Panel lines as real seams, darts and pleats, a slit's own pin: what the older list had, now as changes to pieces.
8. **A pattern someone can sew from** (owner, 2026-12-28: "We should eventually be getting a usable pattern out of this"). **Begun** 2026-12-30 (I79; `core/paper.ts`, `core/making-up.ts`, `adapters/pdf.ts`): the pieces at life size over A4 or Letter, each with its name, how many to cut, the grain, the numbers of its seams, notches, 1 cm to spare at seams and 2 cm at hems, and how it is sewn. Pieces are printed whole and not on a fold, which is easier to understand and takes more paper: a dress is about 40 pages. A band, a cuff and a collar are cut twice, one for the inside. Looked at on the screen page by page for a dress, a top with and without sleeves, skirts and trousers. Left, in this order:
   1. **Print one and sew it**, a skirt first: whether the square is 5 cm, whether the pages meet, whether the words are understood. This needs a person.
   2. **The waist of a dress.** **Done** 2026-12-30: each piece of a skirt starts as wide as what it is sewn to and runs out to its drawn width over a hip curve, on every body; a skirt by itself goes round the waist with about 5 cm of ease (it had 10). Edges sewn together down a skirt are equally long (`tests/waist.test.ts`). Left: a narrow skirt is pulled about 13 % across, in a small place just under the waist in front, and its hem hangs nearly 2 cm higher in front than behind; for a skirt without a band 5 cm of ease is still loose on paper.
   3. ~~**Openings as pieces.**~~ **Built 2026-12-30.** What opens a garment is data in the library (`opens` in `makings.json`). A front or back that opens is two halves with a seam between them, closed on the figure; a waistband is parted with it; the paper marks where a zip ends, gives a strip for buttons or a flap for a fly, and tells how each is sewn, in its turn. Left: nobody has sewn one; the figure cannot wear it undone; a seam of one's own across the middle keeps the piece whole.
   4. ~~**Facings, pockets and a turned collar.**~~ **Built 2026-12-30** (`tests/sewn-on.test.ts`). A collar lies on the shoulders, one flat piece bent as those shoulders ask. Pockets, two at the hips or one on the chest of a top, are small pieces that ride on the cloth, with a line on the paper where they go. A neck has a facing, on paper only, and nobody is asked. Left: nobody has sewn one; a pocket cannot be moved or made larger by hand, and a top with a deep neck has no room for one; an armhole without a sleeve is still folded in; a shirt collar with a stand and a fold; a pocket in a seam. In the finer cloth of the walk (seen on one dress, on a desktop card, 2026-12-30) pockets ride along and the collar lies right, but its edge comes through the dress in places. A round neck is also pulled towards a V there, with or without a collar: the cause is not looked for yet.
   5. What a dart folds away at the edge is cut straight across, so its fold is a little short within the seam's 1 cm.

### Cut to other measurements

The figure is a fashion drawing: bust 73.5 cm, waist 53 cm, 137 cm from waist to floor. No pattern cut for it fits anyone. Making its pieces larger does not help, because the proportions differ, so the design is **carried over**: the drawing stays on the figure, a second body nobody sees is shaped to the measurements, the drawing is laid on that body by the same landmarks (neck, waist, fork, knee, floor), and the same engine cuts for it. The waist of both lies at the same height and the floor moves, because the engine holds heights near the shoulders as numbers.

1. to 7. **Built** (2026-12-29): the measurements and how the others follow (`core/measures.ts`), the body shaped to them and the drawing carried over (`core/carry.ts`), the blocks drafted in the browser (`core/tape.ts`, `adapters/draft-freesewing.ts`), `Order.body`, the record `pattern-measures`, the closed line *Measurements* on the sheet of pieces, and the command `measure`. How it works is in [architecture](architecture.md). **Measured first**: a skirt takes 0.1 s on a desktop, a dress up to 0.4 s, too slow to follow a sliding finger, so the pieces follow when it rests. Every kind is cut for every measurement as far as its tape goes, with every piece it has (test). Left: how long it takes on the iPad; a measurement is kept with each pattern, so somebody who sews for themselves sets it on every garment; a waist larger than the bust cannot be drafted, so the bust goes along.
8. **The seat of trousers.** Does not hold up the first version, which is there to learn from. Much closer since 2026-12-30: the solver's legs are no longer thickened at the top, where they hardly swing, and a thigh is three blocks, so cloth falls in under the seat. The seat is cut for 87 cm round hips of 78, where it was 103. On paper that is still loose.
9. Also to settle before paper: edges moved by hand on a piece are moved by as many centimetres on every body.

### For others to read: the notebook as an exchange format

From the owner, 2026-12-28: "SRS is a transfer format. It would let a generic reader work with it. There is no need to bake all this into the app. [...] The tech demo here is actually that SRS can handle a specific format for interchange and interoperability. A fashion team would be discussing their house style, working on what fabrics and techniques to use, exploring themes and ideas. SRS can hold all these - and then different tools can focus in on their part."

So the demonstration is a tool for one craft whose work joins a wider conversation, and a transform into another format is written outside the app, by anyone. What a reader outside would miss today:

1. **The cut pieces are not in it.** A pattern's record has the outline, the seams and the settings, and the app works out the pieces. To write DXF one would have to build the cutter again. **Built** (2026-12-28): *Save the whole notebook* writes a `cut-piece` record for each (`core/finished.ts`): outline, edges, what each is sewn to, cloth. What is drawn on a piece goes along as a picture in its place (`piece-picture`). They are written only then, and never read back. Necks and hems are cut in smooth lines (**done**, `core/curve.ts`). Waistbands and cuffs go along as pieces. So do collars and pockets. Left: facings, and where a pocket lies on its piece, which only the paper knows.
2. **Names that lead nowhere**: a cloth, a sleeve or a kind is named by its id in the app's library. **Built**: what a notebook uses goes along as `library-part` records.
3. **Units** are said in the repository's guidance and in the words of some fields, not on every field.
4. **Links that are only text**: a pattern names its tracing by key, and a garment its print. A print that is put on once has a true link (`own_print`); new types are made like that.

What stays true when it is an exchange format: work comes back as well as going out, so ids stay the same from one export to the next, and what a tool does not understand it leaves alone. The store already leaves the records of others as they are.

**Decided** (owner, 2026-12-28): "We can use SRS as a storage format as needed. We can use it at rest. We just don't have to think in SRS." So the store and the `.srs` file stay, and nothing above `src/adapters/srs` takes its shape from SRS: a garment, a pattern and a command are what the work needs, and the adapter says them as records. If something is awkward as a record, the adapter carries the awkwardness.

**The demonstration** (its team part left out for now, see *What comes first now*): a small repository of a team (house style, cloths, a theme, some decisions with their reasons); an outfit exported with its pieces and linked to that theme; a script that shares no code with the app and turns a pattern into SVG at full size, then DXF (**built**: `examples/`, with a notebook, a guide to it, and a PDF for A4 as well); and an assistant asked "does this outfit follow our house style?", answering from the records alone.

### Stage 7. The library is yours to add to

1. The library stays plain JSON, read by `readLibrary`. What a notebook uses from it goes along in the `.srs` file (built), so a reader outside knows what a cloth or a sleeve is. That the library can be said in SRS was tried 2026-12-28 for everything but pieces: it goes in and comes out the same. It is not turned into a repository of its own unless someone needs one.
2. A part of your own put into the drawer (I58), and used in the next notebook.
3. Pictures for the parts, listed under Assets (S12).

### Stage 8. The assistant at the table

In the app it reads and changes the notebook by the sketchbook's own tools, which speak of garments and pins. An assistant that has only the file reads its records, with any SRS tool. Pointing and offers are there since stage 3; what is left of the older plan is a list of changes on the screen, and undo for the assistant.

### Later: hair and shoes

From the owner, 2026-12-28. Hair helps to see an outfit, and shoes are plainly part of the designs on paper: nearly every coloured figure in the nine photos has hair, and many have heels or boots. The guide has it as I63. A shelf of things to dress the figure up with, not garments.

1. **An entry of the library** for each: a small 3D model, where it sits (head, feet), which of its parts take a dye, and for a shoe how high its heel is. Data like any other (B17), listed under Assets with its licence (S12).
2. **Where they come from**: the figure is MakeHuman's, whose makers and users also share hair and shoes that fit it. Each one's licence is to be checked; only what may be passed on goes in.
3. **Shoes first.** They hang on two bones and do not move. A heel needs the figure to stand on its toes, standing and walking, and so changes where the floor is for a long skirt.
4. **Hair next**, as a stiff shape that turns with the head: short, a bun, long and loose. Long hair will go through shoulders and collars at first. Hair that falls is a test of its own, and has to share the solver's time with the cloth on the iPad.
5. Hats, bags, belts and tights after that. Tights and stockings are a print on the figure's skin.

It can be built at any time after stage 2, since nothing else waits for it. An outfit's record gets a list of what it is dressed up with, which is a new version of its type.

### Kept from the order before this one

Not dropped, and to be fitted in where they touch a stage: sewn-on things with a shape, and in the picture and 3D file; paint on the figure itself (I49), with Test D's two changes; a sheet of its own for a sleeve, which becomes a close-up on the board and a piece on the mat.

Known rough edges, all small: a piece with a slit shows as two parts on the Pieces sheet; marks are thin on a small garment; a gathered seam ends 15 to 20% longer than asked; a puff is modest in soft cloth; "See it worn" has no undo of its own; the basket cannot be emptied.

## Moving to another machine

Everything needed is in the repository. The work of this plan was on the branch `srs-foundation`; it is in `main` since 2026-12-30. `npm install`, then `npm run dev`, which also fetches the SRS engine (a pinned build, checked by its sha256) into `vendor/`. Before using `npx vitest` or `npx vite` directly, run `node scripts/fetch-srs.mjs` once. Checks: `npx vitest run` (510 pass, 1 skipped, on 2026-12-30), `npx svelte-check` (the real type check), `npx vite build`, and `npm run look` for the browser walk-through, which needs Playwright with Chromium and, for its accessibility pass, a path to `axe.min.js` as its second argument. The walk-through draws 3D in software, which on one desktop took 33 s to open the page and ran out of time; with the machine's own graphics (`--use-angle=gl --ignore-gpu-blocklist --enable-gpu`) it opened in 2 s.

What did **not** come along, because `lab/private` is git-ignored and lived only in the cloud session:

- The experiments behind Tests A to E (`lab/private/exp-*`): scripts and numbers. Their answers are in the Tests table below. The sleeve study's report and script are kept in [`docs/studies`](studies/sleeves-2026-12-28.md).
- The owner's notebook photos used for trying out, and every try-out picture. They were never in the repository.
- The built page folders that were uploaded as artifacts. They are rebuilt with `npx vite build`: the sketchbook is `dist/index.html` with the assets it names, the guide `dist/styleguide.html`, the trials `dist/trials.html`.
- The relay key. It was never written into the repository and must not be: it is typed into the assistant's drawer.

Standing rules for whoever works on it next are in [architecture](architecture.md) (B1 to B19) and the guide. In short: core is plain and tested; one door for changes (commands through `Session.run`); every UI part is in the styleguide before it is on a screen; saved work has one shape and a version; say of each thing whether it is to build, a test, or a note.

## The older road

What was still open before the direction above. The stages above come first; what is here is taken up where it touches them. Each part starts in the guide (B10), and ends with the walk-through passing at three sizes. A stage marked **waits** needs a test or an answer first.

### 1. The notebook's shape, and the way about

Built on 2026-12-28, but for the last two lines: saved work version 9 (outfits wear garments), the trail and Back, an undo that stays with its sheet, the notebook page, the wardrobe, the empty outlines.

The line at the head of the table showed the way you came until the owner could not find their way with it (2026-12-28): the same outfit was on it twice, and it said what Back says. It now says where you are, from the notebook in.

Throwing away is built too (the basket, I47).

Left of it:

1. **A copy** of a garment.
2. **At a garment, the outfits that wear it**, in the pile beside it (I18).
3. A phone has no room for the line that says where you are; it shows only the way back.
4. Emptying the basket; throwing away a part cut off a garment by itself.

### 2. Making

| What | Guide | Waits for |
|---|---|---|
| Layers that sit right: an inner garment is held close where an outer one covers it | I26 | Test A is back: build it for a tucked top first, acting only where cloth comes through; a full skirt under a top needs the owner's eye |
| ~~A piece's own cloth in the fall~~ | I12, I19 | built 2026-12-28: a piece of another cloth falls as that cloth (weight, stretch and stiffness; how lively is still one number for the garment) |
| ~~Cuts of your own~~ | I48 | built: the scissors cut a seam of your own on the pattern. Left: seams that cross, trousers, scissors on the figure |
| Paint on the figure itself (I49) | I21, I23 | paint on the flat pieces is built; on the figure, Test D's two changes are still to do (a dab across a seam, and stopping the pen at the body) |
| ~~Pins put in and taken out~~; moved with the keys | P21 | built but for the keys and a ring on crowded pins |
| ~~A slit~~; a pin of its own kind to set its height | I52, note *Slits* | built as a making (one side, the other, both). Its height is fixed |
| The sheet shows a piece's print; twins told apart | I19 | nothing |

### 3. Hands

Two fingers move and enlarge the sheet: **done**. Undo and redo by tapping with two and three fingers: **done**. A redo button: **done**. Left: tools on the other side for the left hand (I2, I4, I7, P4). The finger that holds while the pen draws, and the mark shown before the pen lands (I5, I8), **wait** for the owner's test on the tablet.

### 4. Keeping

A whole notebook saved to a file and opened again, and more than one notebook: **done**. Hosting on Cloudflare (static files): **done** 2026-12-30, `npm run deploy`. Sewing moved off the page's own thread (I17). Sync through a Worker that fills `BookStore` over R2 is a note.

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
| H | Are the board's strokes kept as lines or as pixels? | A board with 200 drawings on the tablet, both ways: moving about, pulling closer, the crayon, the eraser, picking a garment out of a drawing | Made (2026-12-28): *The board* on the trials page, waiting for the owner on the tablet. In a desktop browser, 200 drawings moved at 47 pictures a second as lines and 60 as pictures. Not on the page: picking a garment out of a drawing. Lines stay sharp when pulled closer and are small to keep; the crayon, the eraser and picking a garment all work on pixels today |
| I | Does moving a drawing under the tracing feel natural, beside moving the sheet itself with the same two fingers? | *Under the tracing* on the trials page, two ways: by what is in hand, or by how many fingers | Made (2026-12-28), waiting for the owner |
| J | Is SRS quick enough in the browser on the tablet? | The adapter behind the real app, with a notebook of 20 outfits, 60 garments and 280 drawings | **In Node, yes** (2026-12-28): a moved pin is kept in 1 ms, a drawing of 100 kB in 1 ms, the notebook opens in 4 ms and is written to one file in half a second. The engine is 10.8 MB, about 2.4 MB sent. In a desktop browser, with a small notebook, the first file was made in 1.3 s, fetching the engine from the same machine. Not tried in Safari or on the iPad |
| K | Can a piece's edge be moved by hand and the garment still be sewn well? | In Node: the side, the armhole, the sleeve head and the seam under the arm of a top, moved by 5 to 30 mm both ways, whole or in the middle, with and without sleeves: 74 garments (two of them as drafted), each hung and measured | **Yes** (2026-12-28), for an edge that is sewn. All were sewn whole and came to rest. Up to 20 mm in and 30 mm out the cloth is pulled about as much as in the garment as drafted; both sides taken in by 30 mm is simply too small, and is measured so (a third longer than it was cut). Two things were learnt: the stitches must be spread evenly again after a move, or the partner is stretched in one place (one thread up to 6 times its length, now 4 at the worst, where the drafted top has 2.3); and an edge longer than its partner is eased in, so the two lengths have to be shown. **Not so for a neck and a hem**: they are no edges of a piece today but a cut across the sewn garment, so they still belong to the outline. Not tried: skirts and trousers moved by hand, walking, the screen |
| L | Is a chalk in the roll the right way to point, or is choosing a thing enough? | The trials page: ten things to point out, with the chalk and by choosing | Made (2026-12-28): *Pointing*, waiting for the owner. A script said all ten with the chalk; by choosing, four of them cannot be said (two stretches of an edge, a place on the cloth, a button) |
| M | Can a printed figure be known again under a drawing? | The nine photos: ten or more figures whose joints are first set by hand, then found by the machine | Answered (2026-12-31): yes, when enough of it shows. Four of seven that come back, none wrong. Our own poses are no key to them; a figure that was stood once is. Left: photos the rule was not set on |
| N | Do two fingers, the pen and a resting hand get along on the iPad, for the board? | *The board* and *Under the tracing* on the trials page; the board counts how often a resting hand was ignored | Made (2026-12-28), waiting for the owner |
| O | Can a design made on the figure be cut for a body with real measurements? | In Node: three bodies (bust, waist, hips 80/64/89, 88/72/97, 104/88/112 cm), each shaped from the figure, its blocks drafted anew, and a skirt, trousers, a top with sleeves, cuffs and a stand collar, and a dress carried over and cut (`lab/private/exp-measures`) | **Yes** (2026-12-29). All twelve were cut, with every piece the figure's has. Chest and waist of the bodies came out within 1 cm, hips within 4 cm. Not good enough yet: trousers (see *Cut to other measurements*), and the waist seam of tops and dresses. Not checked: hung on such a body, sewn in cloth, or how long it takes on the tablet |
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

1. A brand-new notebook opens at a first sketch; one that was used opens where it was left.
2. A sheet keeps its own pose and photo when sketches belong to outfits.
3. A relay key for each person, until the sketchbook has an address of its own that the relay can know.
4. The nose line on the blue figure stays out.
5. **A neckline or a hem is a line, not a part.** It shapes the edge of pieces that are there; sleeves, collars, cuffs, waistbands and pockets are parts with pieces.
6. **An assistant may read the records of a file directly, and changes a notebook only by commands**, so nothing gets in that the sketchbook would refuse.
7. **SRS comes before the board and the pieces.** The other order would show the new way of designing sooner, and keep each new thing twice.
8. **Chalk is not kept, notes are.** A chalk mark goes when the page closes; one tap makes a note of it.
9. **An assistant sees what is in front of you whenever its door is open**, and the drawer says so. There is no separate switch.
10. **A photo comes in as a drawing, and the garment is found by tracing it.** Today the garment is cut out of the photo at once.

## Notes

### Pieces: what else

- An entry for a piece the pattern does not have now (sleeves taken away) is kept, and comes back with the piece.
- **Guessing from the drawing** (owner, 2026-12-27: "guess the cuts from the drawing if it uses different colors or draws the lines as panels"; 2026-12-28: "Let's add it later. Simple first"). Two guesses, the first much cheaper. Which piece is which colour: for each piece, the drawing's colour where the piece lies on the page. Where the cuts are: a border between two flat areas of colour, or a pen line from edge to edge, offered as a line of *cuts of your own*. Either is an offer, shown in chalk and taken with one button, since shading or a drawn print will sometimes read as a panel.
- Shaping at a seam (a dart, flare let in) is more than a line across a piece.

### The assistant: what else

**From the first outfit an assistant made over MCP** (2026-12-28, as reported by the agent that read the notebook afterwards; the notebook itself was not looked at here). It is a red outfit with flames. The notebook validates.

| Found | What to do |
|---|---|
| A print can only repeat, so seams were cut to place a picture | placed pictures: stage 3, item 6.3 |
| No notes, so nothing says why it is flames | ask an assistant, in what its tools tell it, to leave a note of what is wanted and why when it designs something (I64). **Built**, not yet tried with a real assistant |
| New colours, cuts and sleeves lie on records that say you made them | **Built** (I71, `core/hands.ts`): a tally of who changed what of a garment, a sketch or an outfit, when last and how often. It is saved, stands under More, an assistant reads it with the garment, and in SRS it is a `change` record beside the thing |
| Prints are paths already, patterns are named points in metres | both stay as they are. As SVG a pattern would lose which pin is the waist and what is sewn to what |
| Pen and crayon are pixels, which an assistant can neither read nor change | strokes as data: points, tool, colour, pressure. The crayon, the eraser and picking a garment out of a sketch work on pixels, so Test H comes first |
| A print or a pattern can only be seen by something that knows clothes | an SVG picture saved beside each, as an export and never as the source. That srs-web shows attached pictures is work in that repository |


- The relay allows 30 seconds for an answer and 700 KB for one, and one open tab for a door. Pictures are small (200 by 300 for a sheet).
- **Kept in SRS**: yes. This turns round an earlier answer of the same day ("The notebook does not need to be SRS"). See stage 2.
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
| 7 | Paint is in the picture and the 3D file, and so are prints put on once | built: the 3D file has one picture of the flat pieces for each garment |
| 8 | A piece shown large, to paint a detail | built: two fingers pull the sheet of pieces up to eight times as large (I50), with the size and the colours beside it |
| 9 | Paint carried from one garment to another, or a painted motif kept as a print | **Note** |

#### The tracing stage: what is being tested

Trials are on the page `trials.html` (**Tests**, not built into the sketchbook):

1. **Only the page (I50).** **Done**, on every sheet. What lies beside the page is now a rule and no longer a guess (I73; owner, 2026-12-29: "the mini toolbar is arbitrary. Why those colors? No size?"): the slip of the tool in hand, made small. The mark at its real size and the tape first, then the colours this page is drawn in, five at the most, then the box with all of them. The eraser has the first two; tools that mark nothing have nothing there.
2. **A cleaner thread (I34).** **Built** after the trial, which is off the page again: the thread is one smooth curve held by its pins, a tap on the thread puts a pin in, and a pin's slip makes it a corner or takes it out. **Tried on the iPad**, and works. Still to build: a ring on pins that lie under one finger, and moving pins with the keys.
3. **Makings (I52).** **Built**, and its trial is off the page too, as far as the table in *Standard elements, by kind and by side* says: kept on the garment, offered by kind and side, marked on the sheet, and cut for an open front, a slit and a vent.
4. **Shapes from a drawer (I54).** **Built** for necklines (eight) and hems (five): a library of shapes written as a few pins without a size (`src/library`), put on by the command `put_shape`. A kind of garment is one whole in `src/library/kinds.json`: its names, whether it can be cut, its makings and its shelves of shapes. Sleeves have a shelf too (nine, chosen on the pattern). **To build**: shelves for cuffs, collars and waists, which wait for more than one piece on an edge.
   **Decided 2026-12-28**: the drawer and the slip stay two, and say how they differ. The drawer is *Cut line*: it changes the outline of the garment. The slip says *How the front is made*, and never changes that outline, even where it opens the cloth, as a slit does. A pattern someone can sew from needs both, and needs to know which is which. The owner asked for a merge or for clarity, and not to break what only needs clarity.
5. **Alike, pin by pin (I51).** **Built** (2026-12-29). Each pin has a twin; a pin can be let go alone (an off-the-shoulder dress), and brought back.
6. **What you can do comes to your hand (I72).** Asked for by the owner 2026-12-29: managing pins is the main work on the pattern, and it should not mean going back and forth to a slip. **Tried on the iPad**, and works. The rules, asked for after that:
   - **When**: the thing lies on the page under the hand; what is done to it is done again and again with the same tool in hand; one tap does it, and Undo takes it back. All three, or it stays on the slip at the side.
   - **With which tool**: Pins, the one that takes hold of things. A pen held still is drawing a dot.
   - **What is on it**: only what is about that one thing. Four at the most, no number, no name, nothing that opens out of it. First what it is, then what can be done, and what takes it away last. What cannot be done lies there pale.
   - **Never** the only way to a thing.

   | Held | What comes up | Where it stands |
   |---|---|---|
   | A pin of the thread | Smooth, Corner, Take out | built, tried on the iPad |
   | The bare thread | Pin here | built, tried on the iPad |
   | An edge of a cut piece | Pin here, As drafted | built |
   | A pin on that edge | Take out, As drafted | built |
   | A seam of your own | Take out | built |
   | A print put on once | Straight, Take off | built |
   | A drawing on the board | to be said when the board is built (stage 4) | to build |
   | A piece of cloth, a note, the figure | nothing: what is done to them is a choice among many, or words, and belongs on a slip | ruled out by the first rule |

   - **To test**: sliding onto a choice and lifting, without a second tap.

#### Sleeves in detail: the plan

A study (an agent's; its report and script are kept in [`docs/studies`](studies/sleeves-2026-12-28.md)) ran 15 sleeves through the real pattern engine and cloth solver, standing, in cotton. **Gathering works**: a longer edge is already sewn to a shorter one, because seams are joined by the names of their stitches.

| Sleeve family | Where it stands |
|---|---|
| Lengths, flared, bell | **Built**, on the Sleeves shelf |
| Puff, bishop | **Built**: the fix is in (`threads` in `sew.ts`), and a free edge can be drawn in |
| Shirt cuff | Ran as a closed band. Needs the engine to take more than one piece for an arm. Placket and buttons not tried |
| Half-circle flounce | An extra piece, no gathering. Not run |

Known limits from the study: a gathered seam ends 15 to 20% longer than asked, and the cause is not found; folds are coarse, about 5 cm wide; a puff sags in soft cloth; walking in a gathered sleeve was not run; an arm held out ran once and stretched the armhole seam.

Order of work, smallest first. Steps 1 and 2 are built; the rest are **to build**.

1. A shelf of sleeve lengths and flares in the Shapes drawer (I54), for kinds that have sleeves. **Built**: seven sleeves, chosen on the pattern, both alike.
2. The thread fix, then puff and bishop on the same shelf. **Built**: a seam is as long as its shorter side, a free edge can be drawn in, and Puff and Bishop are on the shelf. A puff is modest in soft cloth, as the study said.
3. More than one piece for an arm: bands, cuffs, flounces.
4. A sheet of its own for the sleeve in the garment's pile: the arm held out, with thread and pins. The figure lifts that arm only while that sheet is in front. **Test first**, on the trials page.
5. Close-up: two fingers enlarge the sheet (I50, **done**); a tap on a cuff or collar brings the figure close, and the way back steps out. **Test first.**

Ruled by the owner: when the page is enlarged the figure stays as a small inset (I50); both sleeves are one until parted.

What the pen is for on a tracing: the tracing is the garment drawn again on the straight figure, front and back, with only its own lines. The pen there is for what a thread cannot hold: seams, panels, pockets, trims, where a print sits. With a taut thread the pen no longer has to carry the outline as well.

### Standard elements, by kind and by side

Each kind of garment has standard elements, and each element belongs to a side. They are the makings of rule I52, kept in `src/library/makings.json`: one list, and each kind names its own. A new kind (a cloak, a jacket) is one more entry that names its elements, its shelves of shapes, and whether it is cut.

Three steps for each element: **said** (kept on the garment, offered on the slip of its side), **marked** (a quiet mark on the sheet), **cut** (the cloth is cut for it, and the figure shows it). Between marked and cut there is **sewn on** (built 2026-12-28): every element that is marked and not cut shows on the figure as buttons and lines of stitching that move with the cloth (`trimsOf` in `core/making.ts`, drawn by the stage). So "no" in the Cut column below means sewn on, except *At the neck*, which is only said.

| Element | Kinds | Side | Choices | Said | Marked | Cut |
|---|---|---|---|---|---|---|
| The front | top, dress, coat | front | closed, buttons, zip, open | yes | yes | yes, parted in the middle |
| Shaping | top, dress, coat | front, back | plain, darts, panel lines | yes | yes | no |
| The back | top, dress | back | closed, zip, buttons | yes | yes | yes, parted in the middle |
| Sewn at the neck | top, dress, coat | both | plain, stand, collar, hood | yes | no | all but the hood |
| Pockets | skirt, trousers, dress | front | none, two | yes | yes | yes, as pieces that lie on it |
| A pocket | top | front | none, one on the chest | yes | yes | yes, where there is room |
| At the waist | skirt, trousers | both | plain, band, elastic, tie | yes | yes | band only |
| It fastens | skirt | both | pulls on, at the side, at the back | yes | yes | yes: the back is parted, a side has its seam |
| The fly | trousers | front | none, zip, buttons | yes | yes | on paper: a flap on each leg |
| Below the waist | skirt, trousers | front, back | plain, pleats, darts | yes | yes | no |
| A slit | skirt, dress | both | none, one side, the other, both | yes | yes | yes |
| A vent | skirt, dress, coat | back | plain, vent | yes | yes | yes |
| Hem finish | trousers | both | plain, turned up | yes | yes | no |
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

Pins can be moved, put in, made corners and taken out (I34). Handles that bend a curve are left out on purpose: the thread is taut between its pins, and drawing a stretch again does the rest. If that proves too touchy on a tablet, handles could be something a pin shows only when asked.

### Slits

Built as a making: said on the slip (one side, the other, both), and the cloth is parted along the garment's own side from the hem up, without taking any cloth away (`slit` in `sew.ts`). A vent up the middle of the back is cut the same way. Still a note: a pin of its own kind on the side of the thread, to slide the top of the slit up and down, or take it out.

### Cloth over cloth

Garments do not push each other in the solver, which is the hard part: cloth against cloth is a research subject of its own, and costly on a tablet. Three steps, cheapest first:

1. Drawn in front (there): the outer garment wins where the two are within five centimetres. It fails where the inner one stands further out, as a wide skirt does under a top.
2. Held in (to build): where an outer garment covers an inner one, the inner one is held close to the body. That is what really happens to a tucked top or a skirt under a jumper, and it needs no new solver.
3. Real contact (research): the outer garment collides with the inner one. Jolt's cloth does not do this. It would mean another solver, most likely on the GPU.

### Poses

In the sketchbook (I28): an empty page takes a pose from the figures beside it, and a new page stands as the last one did. Everything after the sketch is on the straight figure: a garment traced off a posed sheet is laid straight, and so is the sketch seen through its tracing paper. The sketch itself is never changed. Still open:

- A sheet that is drawn on keeps its pose. Changing it would mean bending the drawing.
- Seven poses, all seen from the front.
- The blue figure on the page has its inner lines (`core/relief.ts`), as pen lines like the printed figures of the notebook: where one part lies in front of another, along a fold (under the bust, between the legs, the fingers), and round any gap between an arm and the trunk. No shading and no face. From behind there is little to draw: the seat is one line down the middle.

- Figures drawn half turned (pose and angle together), and legs crossed or one behind the other.
- Sleeves on a bent arm are not read. See *Parts drawn on a sheet of their own*.
- Drawing both sides at once works only on the straight figure.
- Arms go through wide skirts, as before.

### The order of garments

The outfit holds the order, from the skin out, and the usual place comes from the kind of garment (`src/library/kinds.json`). Putting a garment on takes off what it stands in for: a dress takes off a top and a skirt. That is right for a first guess and wrong for a shirt under a pinafore, so the outfit level needs both: the guess, and a list to change it in. Whether a top goes over a dress or under it depends on the top, so the guess matters less than being able to change it. To settle there: a jacket is a coat or a top today, and as a top it takes the other top off, which is wrong.

### Garments snap into place

A garment is drawn on the body, so it already is where it is worn, and dragging one about has been taken out. What is left is to snap what does not sit right by itself: shoes drawn beside the foot, a hat above the head, a photo whose figure stands differently.

### Filling a drawing

The first fill is one plain cloth, so it loses the drawing's details: ruffles, pleats, ties, trims. They become elements of their own, added back onto a seam or an edge: a ruffle is a longer strip gathered onto a shorter seam, a pleat is width folded away at a seam. A pattern has the seams to hang them on, the pencil edge has not. Open question: found in the drawing by the sketchbook, or pointed at by hand? By hand first.

### Patterns, what is left

- The lower edge of a short top is bumpy where its darts end (seen 2026-12-28, older than that). It would show on a pattern to sew from.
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
