# A notebook to read without the sketchbook

`flame-outfit.srs` is a notebook saved by the sketchbook: one outfit, a skirt and a top with bell sleeves, with flames put on at the hem and the cuffs. It is here for whoever writes a tool that reads such files: a renderer, a pattern printer, an assistant.

| File | What it is |
|---|---|
| `flame-outfit.srs` | the notebook, as *In and out > Save the whole notebook* writes it |
| `pattern.py` | a reader in one file: it turns the cut pieces into a sewing pattern as SVG, DXF and a PDF for A4. It needs only Python and shares no code with the sketchbook |
| `flame-skirt.svg`, `bell-top.svg` | what it makes of the file, at full size |

```bash
python3 pattern.py flame-outfit.srs --out patterns
python3 pattern.py flame-outfit.srs --garment "Flame skirt" --seam 1.5 --free 3   # cm to spare at seams, and at necks, hems and cuffs
```

## Opening the file

A `.srs` file is a zip. Every record is one JSON file under `records/`. The ones that matter here have:

- `instanceId`: the record's id. It stays the same from one save to the next.
- `typeNamespace`: `org.greenman.sketchbook` for all of the sketchbook's own. **Leave alone what you do not know.**
- `typeName`: what it is, as in the table below.
- `fieldValues`: what it says.

```python
import json, zipfile
z = zipfile.ZipFile('flame-outfit.srs')
records = [json.loads(z.read(n)) for n in z.namelist() if n.startswith('records/') and n.endswith('.json')]
pieces = [r['fieldValues'] for r in records if r.get('typeName') == 'cut-piece']
```

Any SRS tool can open it too, and then finds a sentence on every type and field in the file itself, and the notes and decisions beside the garments. The same sentences are in `src/adapters/srs/notebook.srspkg.json`.

## What is in it

| Type | What it is | Points at |
|---|---|---|
| `outfit` | what a figure wears, from the skin out | `wears`: garments |
| `garment` | name, kind, and `made_of`: cloth, colour (`#rrggbb`), print | `pattern` |
| `pattern` | the drawn outline the pieces were worked out from. A reader of cut pieces does not need it | |
| **`cut-piece`** | one finished piece of flat cloth | `cut_from`: its pattern |
| `piece-picture` | what is drawn on one cut piece, as a see-through PNG in its place on the flat cloth | `picture_of`: a cut piece |
| `placed-print` | a picture put on once, at a place on the body | `lies_on`: a garment, `own_print`: a print |
| `print` | a print made in this notebook, as a few SVG shapes in a square of 100 by 100 | |
| `library-part` | what the notebook uses of the sketchbook's own library: cloths with weight and stretch, prints, sleeves, kinds. `shelf` and `key` together name one | |
| `change` | who changed what about a garment or an outfit, when last, and how many times | `changed_garment` or `changed_outfit` |
| `note` | what someone was after, asked or decided | the outfit, sketch or garment it is on |

From a garment to its pieces: `garment.pattern` is the `instanceId` of a pattern, and its pieces are those whose `cut_from` is the same id, in the order of `place`.

## A cut piece

Shortened, from the skirt:

```json
{
  "name": "Skirt front",
  "key": "kv8vhe3s/now/skirt.front",
  "cut_from": "0977d99b-467f-4816-a5be-02ce08b3c407",
  "piece": "skirt.front",
  "place": 0,
  "cloth": "wool", "colour": "#1b1b1f", "print": "none",
  "outlines": [ { "outline_points": [ { "flat_right": -0.0612, "flat_up": -0.41768 }, "..." ] } ],
  "cut_edges": [
    { "piece_edge": "seam.side-front.r",
      "edge_line": [ "..." ],
      "edge_long": 0.75035,
      "sewn_to": [ { "sewn_piece": "skirt.side-front.r", "sewn_edge": "seam.front" } ] },
    { "piece_edge": "waist", "edge_line": [ "..." ], "edge_long": 0.06407 }
  ]
}
```

- **Units are metres**, everywhere in the file. `flat_right` is to the right, and `flat_up` is **up**, so turn it over for a screen, where y runs down.
- **The grain** of the cloth runs along `flat_up`. The right side of the cloth faces you.
- **Each piece has its own origin.** Lay them out yourself. Only the parts of a piece cut in two by a seam of the maker's own (`skirt.front/abc.a` and `.b`) share one.
- **An outline is closed**: the last point joins the first. More than one means the piece lies in several parts, such as the two sides of an open front, or that one is a hole in the other.
- **Nothing is added for seams and hems.** The outline is the line to sew along. Add what you need outside it.
- **Cut each once.** A pair is two records that end in `.l` and `.r`. Where they mirror each other, `pattern.py` draws one and says to cut two.
- **An edge** is a stretch of the outline with a name. `sewn_to` names the piece and the edge it meets, within the same pattern. With no `sewn_to` it is free, as a cuff is. What no edge covers is free as well: necks, hems, openings.
- **One name can come more than once** on a piece: an edge parted by a dart is several stretches.
- **Of two edges sewn together the longer is eased in**, so compare `edge_long`, added up over the stretches, before you call it a mistake.
- **A dart** is two edges of one piece, sewn to each other, that meet at its tip. Its cloth is left out of the outline; whoever folds it closes the gap with cloth.

## What is drawn on a piece

A plain piece is its `colour`, with its `print` all over if it has one. What was put on once or painted is a picture:

```json
{ "picture_of": "<instanceId of the cut-piece>", "piece_picture": "<documentId>",
  "flat_right": -0.08599, "flat_up": 0.00102, "picture_wide": 0.17197, "picture_tall": 0.75412 }
```

`flat_right` and `flat_up` are where its **top left** corner lies on the piece, in the same metres as the outline. Cut it off at the outline. Pieces with nothing drawn on them have no such record.

The PNG is under `source-documents/`. Beside each lies a file of the same name with `.meta.json` after it, which holds its `documentId`. The drawings of the notebook, such as the sketch, are found in the same way.

To draw a print all over: its square repeats `times` times over 40 cm of cloth, and its `marks` are laid down in order. A colour of `dark` or `light` is a shade or a tint of the dye.

## What to know before relying on it

- **They follow from the pattern**, and are written down when the notebook is saved as a file. The sketchbook does not read them back: a piece changed in the file is not changed in the sketchbook.
- **Outlines are close-set points**, about 4 mm apart where a line bends: smooth curves drawn through the points of the sewn cloth, with its corners kept. Join them with straight lines.
- **Cut for the sketchbook's one figure**, a fashion drawing with a waist of 53 cm, unless a `pattern-measures` record says otherwise: then its pieces are cut for those measurements.
- **Closures, facings and collars that fold over** are not pieces yet. A waistband is (`waistband.front`, `waistband.back`), and so are a cuff (`sleeve-cuff.r`, `sleeve-cuff.l`) and a stand collar (`collar`). `pattern-makings` says what was chosen.
- **A placed print is given on the body**: metres from the middle and up from the floor, seen from the front or the back. One that is put on `round` goes along the cloth all the way round the body and each sleeve or leg at that height, as many as fit in whole ones, so each is a little wider or narrower than it says; it has no `in_a_row`. Where it falls on each piece is in the `piece-picture` records, as pixels, about 7 to a centimetre.
