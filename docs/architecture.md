# Architecture

How the sketchbook is made, and the rules for building on it. What it does is in the [README](../README.md), how it should look and behave is the guide (`/styleguide.html`), and what comes next is the [plan](plan.md).

This page says how things **are**. Where something is agreed and not built it is under *Where this is going*, and nowhere else. A change to a layer, a seam, a rule or the shape of saved work changes this page in the same commit (B18).

## The one idea

The figure on the page *is* the 3D body, seen square on. Everything drawn is stored in the body's own coordinates (metres). So no step converts a drawing to 3D: a garment's edge is already where it is worn, and turning the figure is a camera move.

A photo and a pen meet as early as possible: both become ink on a sheet. One path serves both from there.

```
pen ────────────┐
                ├─> sketch ─ tracing paper ─> edge (thread and pins) ─ cut ─> pattern ─> sewn mesh ─> cloth simulation ─> picture, 3D file
photo ─ lift ───┘   (ink)                      one try per sheet               ▲
                                                                   cloth + dye + print
```

Nothing flows backwards: making never changes a sketch, and a pattern never changes the try it was cut from.

## Layers

| Layer | Holds | May import |
|---|---|---|
| `src/library` | What there is: kinds of garment, makings, shapes, sleeves, cloths, prints, poses and the pattern blocks. Data only, no code. | nothing |
| `src/core` | The notebook and every decision about clothes: edges, patterns, seams, photo reading. Runs in Node, no browser. | itself, library |
| `src/adapters` | One file per outside thing: glTF body, Jolt, animation, IndexedDB, SRS, GLB export, saving files, an assistant's messages (MCP), the relay that carries them (`relay-*.ts`, copied from srs-web) | core |
| `src/stage` | Drawing: three.js scene, ink canvases | core |
| `src/ui` | Components and tokens. No knowledge of clothes. | itself |
| `src/app` | State classes (`*.svelte.ts`): what is on the table, no markup. Components (`*.svelte`): markup, no decisions. The guide. | all |

```
            ui  ◄──────────────┐
                               │
core ◄── adapters ◄──┐         │
  ▲                  ├── app state ◄── app markup
  └───── stage ◄─────┘
  │
  ▼
library (data)
```

## Three seams

Three things are meant to change without the others noticing. Each has one small interface in the core, and a test that says what the interface promises.

| What may change by itself | Its seam | What it promises | Kept by |
|---|---|---|---|
| **Who works on the notebook**: the screen, an assistant, a script | `Session` (`core/session.ts`) with `Command`s (`core/command.ts`) and the reading (`core/reading.ts`). `deskOf` (`core/desk.ts`) offers them as tools. | Every change that carries no pixels is plain data, checked and refused in words in one place. The list of tools is written down in `docs/assistant-tools.json`. | `desk.test.ts` drives a notebook through MCP with no browser, and fails if the written list and the real one differ |
| **The pattern engine** | `Cutter` (`core/cutter.ts`): `refuses(order)` and `cut(order)`. `Workroom` remembers what was cut. | An order is a shape and never a colour. What comes back is a sewn mesh with flat pieces, each with a key that refining the shape does not change. | `tests/cutter-contract.ts`: another engine calls `contract(...)` from its own test file |
| **How it looks and is handled** | The state classes in `src/app` (`Table`, `Door`). Markup and `src/ui` see nothing else. | Components know nothing of clothes; markup holds no decisions. | `layers.test.ts`, `guide.test.ts` |

Two more seams were there already: `ClothSim` (`core/sim.ts`, filled by Jolt) and `BookStore` (`core/store.ts`, filled by IndexedDB).

```
   an assistant ── relay ── mcp ──┐
                                  ├─> Desk ─> Session ─> apply(Command) ─> Book      (core: no screen)
   the screen ── markup ── Table ─┘              │
                             │                   └─ World ◄─ Workroom ◄─ Cutter ◄─ the house engine
                             └─> Stage, ClothSim, BookStore                         (pattern, sew, sleeve, trousers, leg, mould, garment, tape, carry, blocks)
```

- To put in **another engine**: fill `Cutter`, pass the contract, and hand it to `Workroom` where `house(fig)` is handed in now (one line in `Table`). An engine on a server would need `cut` to wait; that is a change to `Cutter` and `World`, and to nothing above them.
- To give **an assistant another way in**, or to drive a notebook from a script: make a `Session` and a `deskOf(session)`. No file under `src/app` is needed.
- To **change the screen**: `Table` is what markup may use. It holds where you are, what is in hand and the figure; every change to the notebook it passes to the session.

## Building rules

Each rule says how it is kept. "Test" means the build fails when it is broken; "review" means a person has to look.

| | Rule | Kept by |
|---|---|---|
| B1 | **Imports go one way.** The table above is the whole list. A layer that needs something from above it gets it handed in. | test: `layers.test.ts` |
| B2 | **Core is plain.** No browser, no canvas, no three.js. Anything about what a garment is or how it changes is decided there, in a function that can be called from a test. | test: `layers.test.ts` |
| B3 | **One owner for each outside thing.** A package belongs to one layer, and an adapter is one file for one thing. What may be swapped is an interface in core (`ClothSim`, `BookStore`) that an adapter fills. | test: `layers.test.ts` |
| B4 | **Components know nothing of clothes.** `src/ui` imports only itself, takes every colour from `tokens.css`, and every component is a part in the guide, which says whether the sketchbook uses it. | tests: `layers.test.ts`, `guide.test.ts` |
| B5 | **State and markup are two files.** A state class holds what is on the table and calls the core. Markup shows it and passes touches on. Markup never imports an adapter or the scene, and runes live only in `*.svelte.ts` and components. | test: `layers.test.ts` |
| B6 | **The notebook is a value.** It is never changed in place. Every change is a function in `core/book.ts` that returns a new book, and the state class only chooses which. So an earlier book is an undo step, and two books share what did not change. | tests: `layers.test.ts`, `book.test.ts` |
| B7 | **Saved work has one shape and a version.** `saved` and `opened` in `core/book.ts` are the only way out and in. A change to the shape raises `VERSION` and teaches `opened` to read the shape before, or to say plainly that it cannot. What could not be read is never written over. | test: `book.test.ts` lists every key |
| B8 | **Shape, material and pixels are three things.** An `Edge` knows no colour, a `Made` knows no shape, ink is only pixels, and none is worked out from another after its first guess. | review, by the types in `core` |
| B9 | **Everything is in the body's metres.** Screen pixels end at the state class (`toInk`, `fromInk`). Core never sees a screen size. | review |
| B10 | **The guide comes first.** A change of look or behaviour starts as a rule or a part in `src/app/guide.ts`, with where it stands today. Then core with a test, then state, then markup. | test: `guide.test.ts`; review |
| B11 | **Every core module has a test of its own.** | test: `layers.test.ts`, with a list of exceptions that may only get shorter |
| B12 | **Look for a library before writing a tool,** and give it a row under Choices. | review |
| B13 | **What a person reads is plain words.** Messages, labels and names in the data (`Try`, `Cut`, `Sheet`) are the words on the screen. | review |
| B14 | **One door for changes.** A change that carries no pixels is a command (`core/command.ts`): plain data naming its garment, checked and done there, refused in words. The screen and an assistant both go through `Session.run`, so neither can do what the other cannot. A command that changes nothing gives the same book back. Three changes carry pixels and stay outside: a pen stroke, a photo laid as a sheet, and tracing a garment from a sketch. | tests: `command.test.ts`, `desk.test.ts`; `layers.test.ts` holds the list of what the table still does by hand (it only gets shorter), checks that every command has a control on the screen, and that no file asks for one kind of garment by name |
| B15 | **The pattern engine is behind `Cutter`.** Outside the engine's own files, nothing takes anything from them but types and `house`. | test: `layers.test.ts` |
| B16 | **What an assistant can do is decided in the core.** Commands, the reading, the session and the desk import no screen. The screen adds pictures, and no tool that changes anything. A change to the tools shows as a change to `docs/assistant-tools.json`. | tests: `layers.test.ts`, `desk.test.ts` |
| B17 | **A garment is data.** What kinds, makings, shapes, sleeves, cloths, prints and poses there are is said in `src/library` and nowhere else. `core/library.ts` is its only reader: it checks every entry once and refuses a wrong one in words that name it. Code may ask what an entry says (`cutFrom(kind, 'bodice')`), never what it is called. | tests: `layers.test.ts`, `library.test.ts`, which adds a kind as data alone and cuts it |
| B18 | **This page is kept true.** A change to a layer, a seam, a rule or saved work changes it in the same commit. What is planned stands only under *Where this is going*. | review |
| B19 | **An iPad with a pen and a finger comes first.** Every part is made for it and tried on it; a desktop with a mouse must work as well. Nothing depends on hovering, on a keyboard or on a right click. What is heavy (sewing, reading a photo, opening the store) does not hold up the pen, and memory is counted, since Safari closes a page that takes too much. | the walk-through at the iPad's two sizes; a stage is finished when its test on the iPad is |

Before a push: `npm test`, `npm run check`, `npm run build`, and `npm run look` against a preview, which walks all four places at three screen sizes.

## Data

The notebook is a `Book` (`src/core/book.ts`). While it is open its pixels are canvases; written down they are ids, with the pixels kept beside the JSON in a blob store.

```
Book
├─ outfits[]     Outfit    id, name, sheets[], wears[]   its sketches, and the garments its figure has on, from the skin out. It may wear a garment traced in another outfit
├─ sheets[]      Sheet     id, ink, lines, pose?         a whole outfit on paper; `lines` is the pen alone, which parts garments; `pose` is how its figure stands
├─ prints[]?     Print     id, name, times, marks        prints made in this notebook, named by garments and pieces as those of the library are
├─ notes[]?      Note      id, about, text, when, kind?, to?     words laid on an outfit, a sketch, a garment, a piece or a pin; `to` is the note it answers
└─ garments[]    Garment   id, name, kind, sheet         knows the sheet it was traced from, and belongs to the notebook: one thing in every outfit that wears it
                 ├─ tries[]  Try    id, n, edge, ink{front, back}     one sheet of tracing paper each
                 ├─ made     Made   cloth, colour, print              what it is made of, apart from its shape
                 ├─ pieces?  { [piece key]: cloth?, colour?, print? } only the pieces of its pattern that differ from `made`, and only in what differs
                 ├─ cut?     Cut    kind, edge, from, of              the pattern: its own edge, and the try it came from
                 ├─ was?     Cut                                      the pattern before this one
                 └─ fit?     Fit    arm_l, arm_r, legs                traced off a posed sheet: the limbs its drawing followed there
```

| Thing | Is | Does not know |
|---|---|---|
| `Edge` (`core/edge.ts`) | a thread held by pins: a right half, a left half (the same object while both sides are alike), `pairs` (while they are two: the pins that still move together, by name), and what the back has of its own | colour, cloth, pixels |
| `Made` (`core/cloth.ts`) | one cloth, one dye, one print | any shape |
| a piece's own (`PieceMade`) | what one piece has apart from its garment. `madeOf` gives what it is made of; a key without `.l` or `.r` speaks for both twins | the piece's shape: only its key, which the pattern gives (`Panel.key`) and no change to the edge changes |
| `Try` | one attempt at a garment: an edge, and the pencil marks on both sides of its sheet | the other tries |
| `Cut` | a pattern. Its edge starts as its try's and is refined apart from it | pixels |
| `Sheet` | ink | what the ink shows |

**The library** (`src/library`) says what there is to make and to make it of. The notebook names its entries by id and never copies them.

| File | An entry is | Read through |
|---|---|---|
| `kinds.json` | a kind of garment, whole: how it is spoken of, the blocks its pattern is cut from, its place among those offered, what it hangs from, how far its back opens, its makings and its shelves of shapes. In the order they are worn, from the skin out | `core/kind.ts` |
| `makings.json` | a standard element (an opening, a slit), the side it belongs to, and its choices, the plain one first. A choice may be a `piece` of cloth: its key, the edge it is sewn to and how deep it is (`core/band.ts` cuts it as long as that edge). Or it `opens` the garment: at the front, the back or the side, with a zip or buttons, and how far down | `core/kind.ts` |
| `necklines.json`, `hems.json` | a shape: a few pins without a size, which `putShape` fits to an edge | `core/detail.ts` |
| `edges.json` | a way to cut a hem: one repeat, as places in hundredths, and how wide and deep it is in metres | `core/edging.ts` |
| `sleeves.json` | a sleeve said instead of drawn: a length and its widths | `core/detail.ts` |
| `cloths.json`, `prints.json` | how a cloth falls and looks; a print as one square repeat of dots, boxes and paths (`PrintMark` in `core/library.ts`), its colours said outright or as a shade or a tint of the dye | `core/cloth.ts` |
| `poses.json` | how the figure can stand | `core/pose.ts` |
| `blocks/*.json` | the bodice with its sleeve, and the trousers, drafted from FreeSewing by `scripts/build-block.ts` and `build-trouser-block.ts` (run them with `node scripts/draft.mjs <script>`) | the engine |

A new kind that is cut from blocks there are is one more entry in `kinds.json`. These are still code, and a new one means writing some: how each block is cut and laid round the body (`BLOCKS`), how a making is marked and cut (`making.ts`, `tailor`), how a cloth's surface is drawn (`stage/ink.ts`), and the first guess at what a drawing is (`guessKind`).

**Saved work** is `SavedBook`, version 27. Version 27 added `papers`: the pages of paper that sheets were lifted from, each a photo and the ids of its sheets. One that has no sheet left is not written down. Version 26 added `figures`: the printed figures of a paper notebook that somebody said the pose of; an older notebook has none. Version 25 added `cut.measures`: the measurements the pieces of a pattern are cut for, in metres, and only those that were changed. An older notebook has none. Version 24 added `edge.pairs`: which pins still move as a pair while the two halves differ; an older notebook has none, so there every pin of two halves moves alone. Version 23 added `hands`: who changed what. Version 21 added `cut.moves`: the edges of a pattern's pieces that were moved by hand, one entry for each edge, in one order. Version 20 writes down `cut.makings`, which was named since version 15 but never saved, so an open front came back sewn shut; a pattern from before takes them from its garment. Swapping with the pattern before takes them along, so what the slip says is always what the cloth is cut for. Version 19 added `cut.edging`: how the hem of that pattern is cut, a copy of its own. Version 18 added `prints`. Version 17 added `notes`. Version 16 says what an assistant made. Version 15 added `garment.makings` (what is said about its standard elements, by id) and `cut.makings` (the same, as that pattern was cut for them). Version 14 added `cut.sleeve`: the id of a sleeve from the library, to which both sleeves are cut instead of as drawn. Version 13 made the thread taut: a half's `runs` follow from its pins alone (`taut` in `core/edge.ts`), a pin may hold a `corner`, and pins beyond the named ones have ids `p1`, `p2`… An older notebook's drawn threads get the pins that hold their shape when it is opened (`tautEdge`). Version 12 added `garment.paint`: for each painted piece, by its key, the id of pixels that fill that piece's box as it lies flat (`paintPieces`; the stage lays them over the cloth through one picture of the flat pieces). Before it came version 11. Version 11 added `cut.seams`: seams of one's own, each a line in body metres as seen from the side it was drawn on (`addSeam`, `takeSeam`; commands `cut_seam`, `take_out_seam`). The engine lays each line on the sewn garment (`core/lay.ts`) and sews the pieces again with the lines in them (`sew(panels, h, cuts)`); a line it cannot lay is left out and `pattern.unlaid` says why. The kinds that can be cut are one list, `CUT` in `core/kind.ts`, made from the library: the screen's choice, the first guess and the cutter contract all read it, and `tests/layers.test.ts` fails if a screen file lists kinds by hand. Version 10 added `basket`: what was thrown away, each with what it takes to put it back (`throwAway`, `takeOut`, `held` in `core/book.ts`; commands `throw_away` and `take_out`). A notebook of version 9 opens with an empty basket. Versions 5 to 8 still open: 5 is without `sleeves`, 6 without `pose` and `fit`, 7 without `pieces`. Up to 8 there were no outfits: a sheet had a name and a garment said `worn` and `layer`, and such a notebook opens as one outfit a sketch, wearing what was worn in that order.

```
{ version: 9,
  outfits:  [{ id, name, sheets: [<sheet id>], wears: [<garment id>] }],
  sheets:   [{ id, ink: <id>, lines: <id>, pose?: { hips, back, shoulders, arm_l, … } }],
  garments: [{ id, name, kind, sheet, fit?: { arm_l, arm_r, legs },
               made: { cloth, colour, print, sketch },
               pieces?: { "skirt.side-front": { colour }, "bodice.front": { cloth, print } },
               tries: [{ id, n, ink: { front: <id>, back: <id> }, edge: <edge> }],
               cut?:  { kind, from: <try id>, fresh, sleeves?, edge: <edge> },   was?: the same }] }
<edge> = { right: <half>, left: <half> | null, back: { mid?: [[x, y]], low?: [[x, y]] }, pairs?: [<pin id>] }     left null: both sides alike. `pairs` since version 24; without it every pin of two halves moves alone
<half> = { pins: [{ id, p: [x, y] }], runs: [[[x, y]]] }                                       metres on the body
```

**In memory**, a `Session` (`core/session.ts`) holds the open book and what a book does not: `revision`, which goes up with every change; `log`, the last two hundred changes with who made each (`you` or `assistant`) and the command it was; and the steps that can be taken back, each with the sheet it was made on. None of it is saved.

**Undo** takes back the last change made on the sheet in front of you. `takeBack(current, before, after)` in `core/book.ts` puts back only what that change made different, thing by thing and part by part, so what was changed on other sheets since stays.

**Pages and the figure.** `begun` in `core/book.ts` says whether anything is cut for an outfit. Before that it is its pages: `up` leads from them to the notebook, and an outfit opens there. After that it is its figure. `leaves` gives the pages in order, outfit after outfit. Where a notebook was left is a `Stop` in the browser's own small store, beside the notebook and not in it.

**Where you are** is a `Stop` (`core/trail.ts`): a place, and the outfit, sheet, garment and try in front of you, with the side up and the tool in hand. The way you came is a list of stops. `step` adds to it, `backTo` goes back along it, `up` leads to the sheet that holds this one, `line` is all of those from the notebook in (what the head of the table shows, by their `short` names), and `name` is what a stop is called on its tag. The state class keeps the list; it is not saved. It has no screen: the state class is told of each new book and shows it.

```
Command   { do: 'dress_piece', garment, piece, colour }     plain data; `apply(book, command, world)` gives a new book or throws `Refused`
World     pieces(garment), fits(garment)                    what a command cannot work out from the book: a `Workroom` answers from its cutter
reading   outline(book), garment(book, id, world)           the notebook as plain data with no pixels, under the ids a command takes
```

An assistant reaches these through a `Desk` (`deskOf` in `core/desk.ts`: three reads and the commands as tools; `app/desk.ts` adds `look`, the pictures) and `mcp` (`adapters/mcp.ts`), which answers one MCP message with one reply and keeps nothing in between. `?desk` in the address puts that door on `window.desk`, to try by hand.

From outside, an assistant comes through a relay (`relay.semanticops.com`, or `VITE_RELAY`). `Door` (`app/door.svelte.ts`) opens a channel there and answers what comes down it with the same `mcp` door; the relay keeps no messages, and the door is open only while the page is. A page whose address the relay does not know needs a relay key. The key is typed into the Assistant drawer, kept in that browser's own storage, and sent to the relay and nowhere else: it is never in this repository.

- Pixels are PNG files named by the ids, in the store's second box. `inkIds` lists those a book needs; the store throws the rest away.
- **The shelf** (`adapters/books-idb.ts`, `app/books.svelte.ts`) lists the notebooks of this browser by name and cover. Each has databases of its own (`placesOf`). Taking another one down saves the one in hand and opens the page afresh.
- `BookStore` (`core/store.ts`) is four calls: `load`, `save`, `getInk`, `putInk`. IndexedDB fills it today (`adapters/store-idb.ts`); a Worker with R2 can fill it tomorrow without any other file changing.
- A notebook from the screen before (version 4 and older) opens as nothing: its pieces and pages cannot be read as sheets. It is not written over until something new is drawn.
- `tile` in `src/stage/ink.ts` is the only place where colour, print and surface meet.
- **What a highlighter takes** (`core/pick.ts`): a closed part that a tap lands in, or that a scribble mostly covers, up to the pen's lines.
- **Openings** (`core/half.ts`, `core/middle.ts`, `core/openings.ts`). A front or back that opens is parted by a seam laid at 0 of its flat piece, as a seam of one's own is, and evened with the rest of its neck. Its halves are named `bodice.back/middle.r` and `.l`, so all that is kept under `bodice.back` still finds them (`madeOf`, `paintOn` in the table). For the figure it is a closed seam. How far it is open is worked out from the finished pieces (`openings`), and the paper and what is told about sewing both go by that one answer, also where nothing was chosen and a side has to stay open.
- **What is sewn on** comes in three kinds, by who has to know of it. A **band** (`core/band.ts`, and `core/turned.ts` for a collar that lies down) is cloth of the garment: the solver moves it. A **pocket** (`core/pocket.ts`) lies on the cloth, each of its points on a spot of a thread below. The solver has the garment without it, and `withPockets` makes one mesh of both for the stage, so it can be dyed, painted and tapped as any piece. It is laid straight on one flat piece, and only where none has room, over a seam. A **facing** (`core/facing.ts`) is worn inside, so it is on paper only: the part of the finished pieces within 5 cm of the neck, made by `faced` when the pattern is printed. Garments do not push each other, nor does a collar push what it lies on, so its points are held within 6 mm of their place.
- **The printed pattern** (`core/paper.ts`, `core/making-up.ts`, `adapters/pdf.ts`). It starts from the finished pieces (`finished`), the same that are handed over, and nothing of it is kept. `printed` adds the cloth to spare, notches and numbers and finds twins; `spread` lays the pieces over pages so that few are needed; `steps` says how it is sewn, by the turn each seam has. All that is plain values: lines and words in millimetres. Only the adapter knows what a PDF is, and it needs no package. Its letters are the ones every reader has, so a name in another script than the Latin one is printed as question marks.
- **What is sewn to what** (`core/match.ts`): the edges the engine gives (`pattern.edges(true)`) as the seams of the whole pattern (`seams`), numbered in the order they are sewn, left and right as one. The sheet and the printed pattern both take their numbers from there; and where the numbers go on the sheet, clear of each other. Nothing of it is kept.
- **How a garment goes together** (`core/gather.ts`): where each flat piece hovers before the body, and when it sets off. Only for looking at: the stage moves the drawn cloth, and the simulated cloth knows nothing of it.
- **What a tap means** (`core/apart.ts`): all that is drawn round it, its gaps closed no more than it takes; and where that goes on past the waist, both readings, as one garment and as two, with where they part and whether the drawing itself says so. A line down the middle of the lower part is read too (`middleLine`): where legs part, or perhaps a seam. It never decides for good: the screen shows the likelier one and asks.
- **An edge drawn again** (`lay` in `core/edge.ts`): a stretch may start and end anywhere on the thread. Only that stretch is replaced, pins inside it move onto the new line, and the back owns only its neck and its hem. The line is taken in parts, one for each side of the middle; where it crosses the middle says whether it is the top or the hem.

## From drawing to pattern to cloth

The house engine is asked through `Cutter` (see *Three seams*). Inside it, `tailor` (`src/core/pattern.ts`) reads the neck, straps, hem and width off the drawn outline and cuts flat pieces to match: a bodice trimmed from the block, and six gores each as wide as their share of the drawn silhouette times a fullness. At the waist the drawing does not decide: each gore starts as wide as the stretch of bodice it is sewn to, or as its share of the body with a little ease, and opens to the drawn width over a hip curve. The two sides of a seam are as long as that seam is on the garment as it stands, so they are equally long. `sew.ts` joins them round the body. Every thread rests at the length it has on the table, not at the length of a puffed-out outline, which is what used to make the cloth ragged. It is given the front of the edge and, where the back differs, the back as well. `sleevesOf` (`src/core/sleeve.ts`) takes cloth drawn down an arm off the outline first, and `sleevePanel` cuts it from the block's own sleeve, set into the armhole and held round the arm. `noPattern` says in words why a garment has none; such a garment cannot be cut yet. Where the outline leaves a gap up the middle from the hem to above the waist, `read` shuts the gap for the neck, the hem and the back, and the front panels are trimmed open along it, at least a stitch and a half wide so that the two fronts cannot stay joined.

## Wind

**The walk** is one recorded take, down, round and back, closed so that it goes on for ever (`show/loop.py`, clip `runway`). The clip says itself how far she goes and how she turns; `Walker` keeps that apart from the bones and carries her by it, so a foot that is down stays where it is. With short steps, or on the way into and out of the walk, it is the foot going back beneath her that says how far. Asked to stand, she first comes round on her own steps.

**Finer cloth, where the device can** (`app/finer.ts`). Jolt's cloth is solved all the while and is what everybody sees first. When she walks and there is WebGPU, the garments are cut again with thread half as long (`Order.thread`), every pose of the walk is worked out beforehand (`adapters/rehearsal.ts`), and one round is solved in the background by the method of the film (`adapters/cloth-webgpu.ts`, with what it needs prepared in `core/fine.ts`). The walk repeats, so one round does for all. The fine garment is first carried by the plain one, then goes over to its own round, and back again when she stands. It is given up, without a word, when there is no graphics card, when something not cut from a pattern is worn, when it would take over two minutes, or when threads end up over 1.6 times as long as they were cut. `data-cloth` on the stage's canvas says what became of it. WebGPU is only there on https or localhost.

The solver works in a frame that makes only part of the figure's journey (`Walker.air`); the result is carried to where the figure is. So wind is a dial and not a force: at 0 the cloth never notices it is travelling, at 1 it feels all of it. It is off by default. On four drawn garments, legs start to come through skirts from about 0.2.

## Choices

| Need | Uses | Instead of |
|---|---|---|
| Cloth | Jolt Physics (WebAssembly), one kinematic hull per bone, three for a thigh | writing a solver |
| Finer cloth for the walk | our own solver from `show/simulate.py`, on WebGPU | a library: none of those looked at sews garments and keeps layers apart |
| Seams from a drawing | body distance and bone direction, after Turquin and others, 2007 | server-side pattern models |
| Patterns | FreeSewing's Bella bodice, drafted once for our figure by `scripts/build-block.ts` into `src/library/blocks/bodice.json`, and six gores of our own | drafting a bodice ourselves, or shipping the library |
| Volume where there is no pattern | one Poisson solve: its square root turns any strip into a tube | templates per garment type |
| Meshing | Delaunator + Constrainautor | own triangulator |
| Pen | perfect-freehand on a canvas | a whiteboard SDK |
| Opening without the internet | Workbox (`workbox-build`), which writes `sw.js` after a build | a service worker of our own; `vite-plugin-pwa`, which does more than is needed |

## The notebook at rest: SRS

**The app does not think in SRS.** It is how a notebook is kept and handed over (owner, 2026-12-28). `core` holds garments, patterns and commands in the shape the work needs; `src/adapters/srs` alone says them as records and reads them back. A shape in the core is never chosen because a record would like it, and a transform into another format reads the file from outside and needs nothing from the app.

**Built**, and running beside the first store. The notebook is read from IndexedDB as before (`store-idb.ts`). `beside.ts` lets SRS follow it: started when first asked for, then after every save, and never in the way if something goes wrong there. SRS is not yet what the notebook is opened from.

```
the screen, an assistant ─> Session ─> Command ─> Book (a value)
                                                    │ saved(): SavedBook
                                                    ▼
                                    beside ──> store-idb        read and written
                                      └──────> srs/store ──> SRS engine (WebAssembly) ──> files in IndexedDB, or one .srs file
```

| File | Does |
|---|---|
| `adapters/srs/notebook.srspkg.json` | the types, as an SRS package. The source of what a record may hold |
| `scripts/build-types.py` | writes that package. The types are said there, and only added to |
| `adapters/srs/shape.ts` | a `SavedBook` as records and back. No engine, no files |
| `adapters/srs/store.ts` | the `BookStore`: which records, containers and pictures changed, and what files that makes. Takes the engine and the files as arguments, so it runs in Node |
| `adapters/srs/card.ts` | one record to look at: its fields, its relations, what names it. It knows no type by name, so it can show any record. The drawer *Records* (`app/records.svelte.ts`, I66) shows it and changes nothing |
| `adapters/srs/open.ts` | the only file that fetches the engine, and the files in this browser |
| `scripts/fetch-srs.mjs` | the engine's build and checksum, pinned |

| Sketchbook | SRS |
|---|---|
| Notebook | a repository, with one `notebook` record that lists what there is in order |
| Outfit | an `outfit` record and a container built round it: its sketches, the garments traced from them with their tracings and patterns under them, and what it wears from elsewhere |
| Garment | one `garment` record, a member of every outfit that wears it |
| Sketch, tracing, pattern | a record each |
| Note | a `note` record, under what it is about in the outfit's container, and an answer under its note |
| Print of the notebook's own | a `print` record. A garment names it by its key |
| What makings a pattern was cut for | a `pattern-makings` record that points at its pattern, for the same reason as `edging` below |
| The measurements its pieces are cut for | a `pattern-measures` record that points at its pattern, with only those that were changed. A pattern without one is cut for the figure |
| An edge of a cut piece moved by hand | a `moved-edge` record for each, which points at its pattern and says who moved it |
| A print put on a garment once | a `placed-print` record that points at its garment, and at the print if it is the notebook's own |
| A printed figure of a paper notebook | a `paper-figure` record: the attached picture of its lines, its joints, and its pose |
| A page of paper that was photographed | a `paper-page` record: the attached photo, and the sketches it became. It lies under each of them in the outfit's container |
| How a pattern's hem is cut | an `edging` record that points at its pattern. A published type gets no new fields, so it is a record beside the pattern, and says who made it |
| Something in the basket | the thing's own record, and a `thrown` record that says where it was |
| Pins, seams, what pieces are made of | typed values inside a record. Never JSON in a text field. A point is `{x, y}` |
| A thread's runs | not kept: `taut` makes them from the pins |
| Drawings and paint | attached files. The field says which file is which (`ink`, `lines`, `front`, `back`) |

- **Where a thing came from** is a relation: a tracing is `derived-from` its sketch, a pattern from its tracing.
- **Who made it** is `createdBy`. `Session` signs what is new when an assistant's command made it (`by` on a sheet, try, garment, outfit, pattern or note), so it holds however late SRS hears of it. **Who changed it since** is a tally in the book (`core/hands.ts`): one entry for each thing, topic and person, with the last time and how often. `Session.put` keeps it. Each is a `change` record, whose `createdBy` is who changed it.
- **A `.srs` file** is a new notebook on the shelf. `unpack` refuses what is not a sketchbook, then `opened` in the core reads it like any saved work, and only then is it on the shelf.
- **Core does not know of SRS.** Undo stays in the session.
- **`key` is the notebook's own id**, kept on each record, since the engine gives ids of its own. Commands take keys.
- **Only records of our own types are changed or deleted.** A note from another SRS tool stays, also inside an outfit.
- **The engine does not hold drawings.** It opens a notebook without them, and lets go of a new one once it is on the disk. They are put back for a `.srs` file.
- **Cloths, kinds and prints are ids of the library**, as plain text. They are not a closed list in the type, or every new cloth would be a new version of it. What a notebook uses goes along in the file, so that a reader outside knows what it names.
- **A change to the types** is a new version of the package, and raises `VERSION` with it (B7). A notebook kept with older types is given the new ones when it is next opened (`upgrade_package_bundle`), so a published type or field is never changed, only added to. `tests/notebook-1.0.0.srspkg.json` is the first version, kept to test that.
- **Handed over, a notebook brings what a reader without the sketchbook needs** (`archive(handed)`): each finished piece of cloth (`cut-piece`, from `core/finished.ts`), what is drawn on it (`piece-picture`) and what it uses of the library (`library-part`). They follow from the rest, so they are written only when a file is made, stay as they were then in the kept repository, and are never read back. The same piece keeps its record, and so its id. `examples/` has such a file, a guide to it, and a reader that shares no code with this one.
- **An assistant changes things by commands only** (B14). SRS's own door is for reading.

## Notes

Words laid on a thing (`core/note.ts`, I64). They are a list beside the drawings and the cloth, changed by commands like everything else (B14), so undo holds for them, and nothing is cut or sewn by them.

- **A note on a pin is on that pin wherever it goes.** A pin keeps its id from try to try and into the pattern, so the note names the half, the side and the pin, and not the sheet. A piece is named by the key it shares with its twin.
- **Nobody writes the words of another again.** `apply` is told who asks. An assistant can change, name and take away its own notes only. You can name and take away any, and write your own again.
- **What someone is after is read first.** `read_notebook`, `read_garment` and `looking_at` give the notes with the aims in front, and say who wrote each.
- **It is how an assistant points** (I59): its note puts a ring round the pin or on the piece, a slip says what it wrote, and *Show me* goes there. It never turns your page itself.
- **A note on something thrown away stays**, and is there when the thing comes back. One whose thing is nowhere is not written down.
- **It is a typed record from the start.** SRS can hold an untyped note and give it a type later, but only through its MCP door, not through the browser's build. Its kind can be said at any time, which comes to the same.

## Where this is going

Agreed on 2026-12-28 and **not built**. The order is in the [plan](plan.md). When a part is built it moves up this page and leaves this section.

### A part moves between a notebook and the library

The library is plain JSON read by `readLibrary`, and stays so. A part a person makes comes through the same reader, so it can move from a notebook into the library and back. In the `.srs` file the parts a notebook uses are records of the types the notebook has.

### The cut pattern is the centre

Today a pattern is an edge, and pieces are worked out from it every time. That turns round: **a pattern is its pieces and how they are sewn**, and the edge is how a first one is drafted.

```
Pattern   pieces[], seams[], draftedFrom (a tracing), before (the version it came from)
Piece     key, name, edges[], darts[], grain, cutOnFold, wrap        wrap: trunk, arm, leg or free: which way the engine lays it round the body
Edge      name (armhole, side, neck, hem …), points with corners, notches
Seam      two edges by name, and how they meet: matched, eased or gathered
Part      pieces and seams, and the edge it asks for: a sleeve asks for an armhole, a collar for a neck
```

`sew` in `core/sew.ts` already joins pieces only by the names of their stitches, so it can stay. What `bodice`, `skirt`, `trouserPanels` and `sleevePanel` do becomes a draft: it writes a `Pattern`, and what sews it does not know who wrote it. Laying a flat piece round the body stays code, chosen by `wrap`.

### Pointing at the same thing

You and an assistant share what is looked at (I59) and what is offered (I60). Three things, kept apart because they last for different times:

| | What | Set by | Lasts |
|---|---|---|---|
| **Focus** | the sheet in front, the side up, what is chosen | the screen, by itself. An assistant has one too: what it last read or marked | the moment |
| **Mark** | a `Spot`, a few words, who made it | chalk, or an assistant's `point` | until rubbed off, or the page is closed |
| **Offer** | a mark with the commands that would carry it out | an assistant | until taken or left |

Of these, focus is **built** (`core/focus.ts`, told by the tool `looking_at`) for the sheet, a pin, a piece and a seam. Marks, offers and the full `Spot` are not.

**A print put on once** (`core/placed.ts`) is kept on the garment, not on a piece: a print's id, a place on the pattern's sheet, a width, a turn, and how many side by side. Every point of a sewn garment knows where it shows on that sheet (`uvs`), so the picture is drawn once on a layer as large as the page (`look` in `stage/ink.ts`) and the cloth takes it from there, over every seam. The flat pieces show the same layer, carried thread by thread to where each lies (`carried`). It lies over the print and under the paint. One that goes *all round* is laid along the cloth instead: `core/round.ts` cuts each tube of the garment (the body, each sleeve, each leg below the fork) across at every centimetre and says for each thread what share of the way round it is, evened out over each flat piece, and `ringed` in `stage/ink.ts` draws the ring on the flat pieces from that. The figure takes it from the pieces, as it does the paint. The 3D file knows nothing of these layers, so there each garment has one picture of its flat pieces with cloth, prints and paint in it (`flatPicture`).

**The line a piece is cut along** (`core/curve.ts`). Cloth has a point every two or three centimetres, and its rim is straight from point to point. What is shown on the Pieces sheet and handed over is drawn smoothly through those points: corners stay corners, a point where a seam ends is one, and no point moves, so sewn edges still meet. The garment itself keeps its threads. `trim` in `core/sew.ts` moves a stitch that lies almost on the cut along its seam, so that a hem runs on over the seams.

**A piece changed by hand** (`core/alter.ts`, part of the engine). A `Move` names a piece, one of its edges and how far it goes at places along the way. `alter` applies the moves between drafting and sewing: the stitches keep their names, so every seam holds, the corners take the edges beside them along, and the stitches are spread evenly again. The moves are kept with the pattern (`cut.moves`), go to the engine in `Order.moves`, and are changed by one command, `move_edge`. What a move is and what comes of it (its pins, how an edge will run while a pin is dragged, the same change for the edge it is sewn to, the words for two lengths) is plain geometry in `core/moved.ts`, outside the engine, so the screen can use it without loading the engine. On the sheet of pieces `app/cut-edges.svelte.ts` holds the chosen edge and turns touches into pins; it has no markup, draws nothing, and changes the notebook only through `move_edge`. While a pin is dragged the edge is only foreseen; the pieces are cut anew when it is let go. A sheet that can be pulled larger is a `Window` on it (`core/window.ts`: plain geometry in the sheet's own measure, so a sheet that is cut again keeps its scale). `app/pull.svelte.ts` tells two fingers from one with `Touches`, moves the window, and hands every other touch to the tool in hand; it knows nothing about pieces, and the other sheets are to use it too. `edgesLeft` in `alter.ts` tells which edges a garment has, where each runs and what it is sewn to.

The names of the edges are in saved work, so they are never changed: `side`, `armhole`, `shoulder`, `underarm`, `cuff`, `outseam`, `inseam`, `middle`, the two sides of a dart, and `seam` with the piece beyond it (`edgesIn`). Each ends in `.r` or `.l` where its piece does not say the side, and changing that letter gives its mirror image, walked the same way. What cannot be moved so: the neck and the hem, which are cut across the sewn garment, and the waist, which the darts divide. `pattern.edges` lists the edges that are still there after that cut, with what each is sewn to and both lengths. A move that no longer fits (its piece is gone, the piece would run across itself, nothing can be sewn) is left out, the others are kept, and `pattern.unmoved` says why, as `unlaid` does for seams (`sewnWith`).

**Cut for other measurements.** The drawing stays on the figure. `core/carry.ts` shapes a second body nobody sees from the figure (`shaped`), by how many times as large each part is (`ratios` in `core/measures.ts`), and lays the drawing on it by the same landmarks: neck, waist, fork, knee, floor. Both waists are at the same height and the floor moves, because the engine holds heights near the shoulders as numbers. `core/tape.ts` measures that body as a dressmaker would and hands the numbers, never the body, to a `Drafter`, which gives back the two basic patterns (`Blocks` in `core/blocks.ts`). The one there is, is FreeSewing's (`adapters/draft-freesewing.ts`, 65 kB, fetched when somebody first pulls a tape or a notebook has measurements). The same code drafts the figure's own blocks into the library (`scripts/build-block.ts`, `build-trouser-block.ts`), and a test holds the two to be the same. Then the same engine cuts, and what is drawn on the cloth is carried back, so that prints and paint stay where they were.

What is asked for goes in `Order.body`. A `Workroom` keeps two things apart: `made(cut)` is what the figure wears and pays no heed to measurements, `sized(cut)` is what its flat pieces are of. The Pieces sheet, the edges to be moved there, what an assistant reads of the pieces and what is handed over use the second; the figure, the sewing, a fitting and the 3D file use the first. If no pattern fits, `sized` is the figure's and `unsized` says why. Cutting again takes 0.1 to 0.4 seconds on a desktop, so the pieces follow a finger when it rests, and one pull is one step to undo. Which measurements a kind of garment follows is said with the kind in the library. Changed by one command, `measure`.

**A fitting** (`core/hang.ts`, told by the tool `try_on`) is how an assistant judges. The garment is hung by itself in a solver of its own, so the figure on the screen is not disturbed and may be walking. It is measured with a tape at the chest, waist, hips, thighs, knees and calves: the body, the cloth as cut, the cloth as hung. `noticed` puts what stands out into words. It is a fact about the cloth and no verdict: a gathered seam may be what was wanted. The app hands it to the desk, as it does the eyes; without a figure the tool is not offered.

All three rest on one value in the core, an address for anything that can be pointed at:

```
Spot   sheet, side, and one of:
       pin · stretch (from, to along an edge) · seam · piece · place (x, y in the sheet's own measure) · area · control (a part of the screen, by its name in the guide)
```

- **One address, both ways.** The screen turns a tap into a `Spot` and a `Spot` into a ring of chalk. The desk turns the same `Spot` into words, with what is there: a pin with its place and neighbours, an edge with its length and the edge it is sewn to.
- **A Spot names things by id**, so it still holds when they move. If the thing has gone, the mark says so and is not moved to something else.
- **In SRS** focus is *attention*: live, one for each actor, never saved, and already readable by any agent over MCP (`attention_list`). It reaches a container, a record and a field. A pin or a place is finer than that, so the sketchbook keeps the rest of the `Spot` and tells it through its own tools. Whether SRS's attention should carry a finer part is a finding to take back to SRS.
- **An offer is commands not yet run** (B14). They are applied to a copy of the `Book`, which is what the figure tries on; taking the offer runs them through `Session` as one step. If the book has changed under it, the offer is worked out again or refused, never forced.
- **Nothing is pushed.** An assistant sees focus and marks when it asks. So the question is put to it where you talk to it, and "this" is looked up.
- **What an assistant makes is data** (B17). A sawtooth is an entry for an edge: one tooth, repeated along it. Water is an entry for a print: one repeat, made of lines and flat shapes from a closed list. Never code, and never a picture file from outside. A print is **built** so: `readPrint` in `core/library.ts` reads those of the library and those made in a notebook, and refuses a wrong one in words the assistant can act on. A way to cut a hem is built the same: `readEdging` reads one repeat, the pattern keeps its own copy (`cut.edging`), and `core/edging.ts` sews it on: the hem is cut that much higher, and the repeat is put on below it as cloth of the same pieces, in whole repeats.

### What was meant, and where things came from

A drawing says what a garment looks like, not what it is for. SRS keeps both, and keeps them joined, which is what lets an assistant or another person work on it with understanding (I64).

| | In SRS | Seen as |
|---|---|---|
| **A note** | **built**: a `note` record, laid on one outfit, sketch or garment, with an `answer_to` if it answers another | a paper label in the slip of the thing |
| **What it turned out to be** | **built**: `note_kind` on the same record: `aim` (what is wanted, the feeling, the effect), `question`, `decision` (and why) | the same label, with its kind |
| **Finer than a record** | a piece and a pin are **built**. A `Spot` (a stretch of an edge, a seam, a place on a drawing) comes with chalk | a label at that place |
| **Where a thing came from** | relations: a tracing `derived-from` a drawing, a drawing from a photo, a pattern from a tracing, a version from the one before | the way back, and the versions |
| **Who** | `createdBy` on every record: you, or which assistant | a name on the label |

- **An offer names the aim it serves**, and when it is taken or left that can be kept as a decision with its reason. So the next assistant does not offer the same thing again.
- **Others may write too.** The store changes and deletes only records of the sketchbook's own types. A note left in the repository with another SRS tool stays, also where it lies in an outfit (tested).

### From paper

```
photo ─> the page, flat ─> its drawings ─> each stood on our figure, in a pose ─> a page of the notebook ─> tracing
```

- **The page first** (`core/page.ts`). `findPage` parts paper from table by the dullest of the three colours, fits a line to each side, and looks for the fold: a line of shadow from top to bottom with paper on both sides. `layFlat` takes the slant out. `evened` takes the light out in two goes, since the shadow by the fold is told from crayon only once the drawings are known. `figuresOn` gathers the marks and parts them along the way down the page that crosses least. What only touches the edge is a finger or the table. All in Node, so it can be tried without a browser.
- **A drawing is moved, never bent.** `stature` reads where head and feet are off the pale printed lines. The figure stands under the drawing in a pose, and the drawing is turned and sized as a whole to lie on ours (`app/photo-import.svelte.ts`). The page gets that pose, and tracing straightens what is traced, as for any posed page (`core/pose.ts`). The older way, one garment bent onto the straight figure by its dots, is still there for a garment taken by hand.
- **Hair stays behind** (`core/apart.ts`): a tap below the neck does not take what lies on the head or beside the neck. This holds for every sketch.
- **A printed figure is known again** (`core/known.ts`). A paper notebook repeats its figures, so what somebody said of one is kept in the notebook (`figures`): a small picture of its lines and of where a drawing hid them, its joints, and its pose. It is learned and not built in. That holds for any paper notebook, and nobody's printed figures are in the code.
  - `paleLines` finds the lines by their running on in one direction, which the grain of paper does not. The photo has to be shrunk with care before (`imageSmoothingQuality`), or lines thinner than a pixel fall to bits.
  - `sameFigure` lays one over the other: a shift and a size first, then closer with a little stretch and lean, since the edge of a page is not always in the photo. Only spots that can be seen on both have a say. It says yes when the lines lie on each other, or when nearly all of the cleaner one's are found on the other and that one has smudges. One stretch of the body alone is never enough, as figures share heads and legs.
  - It would rather ask than be wrong. A figure nobody said anything of is not remembered, since standing straight may only be how it began. Told anew, the new answer counts. Of two looks at a figure the one that shows more is kept.
- **The page of paper is kept** (`papers` in the book), laid flat, as a JPEG of some 200 KB. A photo does not fold up small as a drawing does, so it is a file behind a canvas without a size (`shutPhoto` in `stage/ink.ts`), and is opened only to be looked at.
- **What is lifted is the drawing, not the garment.** Which part is the dress is said by tracing (I56), so hair and shoes do no harm.
- **To be kept** (not built): the photo as it was taken, and the drawing cut from it, each an attached file; `derived-from` joins them.
- **In the browser only.** A photo of a notebook is not sent anywhere.

### Drawings leave the figure

*The one idea* above holds from the tracing on, and no longer for sketches. A drawing lies on a board in the board's own measure, at any angle and any size. **Where it lies on the body is said by the tracing**: `under: [{ drawing, move, turn, scale }]`. A tracing may have several drawings under it. Tracing paper, edges, patterns and figure stay in the body's metres (B9).

## Known limits

- Notebooks are kept in the browser they were drawn in, and in files saved from it. Two copies of one notebook cannot be joined, and a notebook cannot be thrown away.
- **Room for drawings.** A tablet has little room for canvases, and wipes them all when it runs out. A finished drawing is therefore folded up small (`core/fold.ts`) and its canvas emptied once others are in use (`stage/folded.ts`); whoever reads a drawing's pixels asks `inks.whole` for them. The folded copy also mends a canvas the tablet has wiped. The store that counts (`MainStore`) says which drawings it has, and one that Undo brought back is kept again: a notebook never points at a drawing that is not there. A page covered in crayon folds up badly, to at most its own size.
- One figure, standing straight. Dresses, tops, skirts and trousers have a pattern, and only what has a pattern can be cut and worn. No coats, and no gathers, pleats or thickness anywhere.
- Trousers need a gap drawn between the legs. They fit a little loosely, because the cloth has to clear legs the solver pads, from nothing at the hip to 30% from the middle of the thigh down; wide legs in limp cloth bunch at the hem; hems are level and the hips are cut from the block (FreeSewing's Titan, `src/library/blocks/trousers.json`, drafted by `scripts/build-trouser-block.ts`), whatever was drawn. Nothing drawn for the back is read.
- Sleeves are read only round an arm that hangs with a gap to the body. They cannot be puffed, cuffed or off the shoulder, a loose cuff can sit astride the wrist while walking, and a long-sleeved dress takes about twice the time of a sleeveless one to work out.
- Garments do not push each other. The outer one is drawn in front where the two are within five centimetres, so a wide skirt can still show through a top that hangs over it. Only cloth whose outside is seen is drawn nearer (`wear` in `stage/stage.ts`): the inside of the far half lies where it is, or the back of a collar would come out in front of the throat.
- A pin can be pulled past its neighbour, which tangles the thread. Undo puts it back.
- On a phone the pins of a small top crowd, so a line is hard to begin between them.
- The house cutter refuses little: a shape far too small for its kind is still cut, into something odd.
- An assistant has no tool to take a step back. A new sheet, a new try and a garment just traced are not steps Undo takes back.
- A garment from a pattern costs the solver about twice as much as two flat panels did.
- Hands pass through sleeveless garments, and arms through wide skirts. Sleeved garments worn with them still meet the arms.
- A slit is not possible yet: every seam is sewn to its end.
- Where a loose sleeve bunches, an arm can still show through a fold: the solver stops points of cloth, not the cloth between them.
- Steps shorten for narrow hems. `strideFor` was fitted to four drawings.
- Sewing blocks the page for up to half a second a piece; move it to a worker when that hurts.
- How a figure on paper stands is said by hand, by a pose or by the dots. A figure drawn half turned is taken as seen from the front.
- `core/separate.ts` and `line.ts` are tested but not joined to the screen: they wait for the scissors.

## Hosting

`npm run build` gives static files. `npm run deploy` puts them on Cloudflare Workers static assets at https://sketchbook.the-greenman.net (`wrangler.jsonc`, headers in `public/_headers`). Notebooks stay on the device. `npx vite build` alone leaves out `sw.js`, which `npm run build` writes after it (`scripts/offline.mjs`). With `?cloth` in the address a line says what became of the finer cloth. Shared or synced sketchbooks would add one Worker that implements `BookStore` over R2.

**On a Home Screen** (I80, `adapters/installed.ts`, `public/manifest.webmanifest`). Only the installed app starts the service worker, so a tab still has the newest version after a reload. The app takes a new version when it is opened, before a notebook is: it is fetched while one is working, and waits for the next time. Everything but the guide and the trials is kept on the device, about 17 MB. An iPad gives the app a storage of its own, apart from Safari's. Files go out through the share sheet there (`save-file.ts`); it needs a fresh tap, so a file that took long to make waits as `Table.ready`. After the first save the browser is asked not to clear the notebooks away.
