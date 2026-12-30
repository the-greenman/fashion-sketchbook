# The runway

Takes the outfits in a notebook and films them being worn down a runway.

    show/make.sh examples/flame-outfit.srs /tmp/flame

It works in five steps, and each can be run by itself:

| Step | Command | What it does |
| --- | --- | --- |
| Export | `node show/run-export.mjs <notebook.srs> <folder> [spacing]` | Opens the notebook with the app's own code. Writes the sewn clothes, their prints, the figure and a plain walk. |
| Size | `python show/size.py <folder> <folder>` | Puts a woman of ordinary proportions in place of the sketchbook's drawn figure, and grades the clothes to fit her: a hem at the knee stays at the knee. |
| Walk | `python show/walk.py <folder> <recordings>` | A real woman's walk, in one uncut take: down the runway, round, and away. Every other outfit gets it mirrored. |
| Cloth | `python show/simulate.py <folder> [--substeps 40]` | Dresses her and lets the cloth move with the walk, on the graphics card (NVIDIA Warp). |
| Pictures | `blender -b -P show/blender/show.py -- <folder> --outfit 0 --camera pose --frames pose-6 --quality still --out out/` | Builds the set, the model and the cloth, then renders with Cycles. |

Only outfits whose garments have a pattern can be shown. The clothes, colours, cloth and prints come from the notebook. The model, the walk and the set do not.

## Needs

- Blender 5.2, ffmpeg, Node, and an NVIDIA card. It was made on 8 GB.
- Python with `warp-lang`, `numpy` and `scipy`.
- A recording of a woman walking and turning round, `Female1_B15_WalkTurnAround180.bvh`, from ACCAD's [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) (`Female1_bvh.zip`). It goes in `../assets/motion`, or wherever `MOTION` says.
- The model's skins, eyes and boots: MakeHuman community assets, all CC0. `blender/model.py` lists where each comes from. They go in `../assets/model`, or wherever `SHOW_MODEL_ASSETS` says.

## Choosing pictures

- **Cameras:** `wide front side low cuff face detail pose back`
- **Quality:** `draft` (960x540), `film` (1920x1080), `still` (2160x3840)
- **Looks:** `--look a|b|c` picks the model. Without it, the outfits take turns.
- **Frames**, 24 a second: a number, or told from where she begins to come round (`pose`) and where she is round (`turn`), as in `pose-20 turn+40`. Those moments differ from one outfit to the next. She stands still for the first 38 while the cloth settles; start at 64 or later.

A shot list like [shots.json](shots.json) takes several shots with one set. `blur` turns on motion blur, which costs about 3 s a frame.

## Time

On an RTX 3060 Ti, for one outfit: the cloth takes under a minute, a film frame 6 to 10 s.

## Patterns as DXF

See [dxf/README.md](dxf/README.md).

## The sketchbook's own walk

The figure in the sketchbook walks the same recording, closed so that it goes on for ever. To make it again, fit it to the sketchbook's figure (so without `size.py`) and put it in `public/body.glb`:

    node show/run-export.mjs examples/flame-outfit.srs /tmp/app .012
    python show/walk.py /tmp/app <recordings> --take left --apart .05
    python show/loop.py /tmp/app /tmp/app/loop.json
    node scripts/add-walk.ts /tmp/app/loop.json      (start from the file as `npm run body` makes it, without a walk in it)

## Credit

The walk is from the Open Motion Project by ACCAD, The Ohio State University, under CC BY 3.0. A film made with it must say so.
