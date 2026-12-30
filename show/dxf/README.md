# A notebook as pattern DXF

`srs2dxf.py` turns the cut pieces in a saved notebook (`.srs`) into DXF for clothing CAD. It needs only Python 3.

```bash
python3 srs2dxf.py notebook.srs --out patterns                                        # to cut and sew: seams 1 cm, hems 3 cm, other free edges 1 cm
python3 srs2dxf.py notebook.srs --out sim --darts open --seam 0 --hem 0 --free 0      # to sew on an avatar in CLO3D or Marvelous Designer
uv run --with ezdxf --with shapely check.py notebook.srs                              # read the DXF back and measure it
```

`--garment NAME` one garment, `--pairs` draws mirrored left and right once with quantity 2, `--notch line` draws notches as ticks for programs that do not know ASTM notches, `--size` names the size.

ASCII DXF R12 in millimetres, one BLOCK for each piece, put in once at 0,0. In CLO3D: *File > Import > DXF (AAMA/ASTM)*, scale mm.

| Layer | What |
|---|---|
| 1 | cut line, and the words programs read: `Piece Name:`, `Size:`, `Quantity:`, `Material:`, `Annotation:`; in the drawing itself `Style Name:`, `Sample Size:`, `Units: METRIC` |
| 2, 3 | turn points, curve points, one for each corner of layers 1, 11 and 14 |
| 4 | notches: a POINT on the cut line, z is how deep, group 50 which way it goes |
| 7 | grain line |
| 8 | dart legs: sewn, not cut |
| 11 | a hole in a piece |
| 13 | drill holes, 1 cm inside the tip of a dart |
| 14 | sew line. Left out where nothing is to spare: the cut line is the sew line |
| 15 | words for people: seam numbers, the same on both sides, and how much to ease in |

What it decides by itself:

- **Hems.** The notebook does not say which edge is a hem. A free edge that looks down, is over 10 cm long and not much curved gets `--hem`, and so does a cuff. A toothed or tightly arched one gets `--free`, and so does the whole hem it belongs to.
- **Hem corners** mirror the side seam, so that the hem fits when it is folded up.
- **Darts** are pressed to the middle, or down. The cut line over a dart is shaped for that.
- **Notches** lie at the same share of the way along both sides. Two mark the back of an armhole. Seams that join more than two edges get none.

Not there: grading, facings, collars and waistbands (the notebook has none), curves smoother than the notebook's points, ASTM's check curves (layers 84 to 87). Layers and names follow Valentina's exporter and public summaries of ASTM D6673. **It has not been opened in CLO3D, Gerber or Optitex.**
