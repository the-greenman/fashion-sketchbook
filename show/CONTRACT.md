# How the parts of the show fit together

`show/export.ts` (Node) -> packs of arrays -> `show/size.py` (an ordinary body, clothes graded to it) -> `show/walk.py` (recorded walk) -> `show/simulate.py` (Warp, GPU cloth) -> .pc2 motion -> `show/blender/show.py` (assembles, renders).

- World in Blender: metres, z up, floor at z = 0. The model walks from about y = 0 to y = -5 (facing -y), turns there without stopping, and walks back. x = 0 is the middle of the runway.
- Film: 24 frames a second. Bones are exported at 96 a second.
- `blender/common.py` has the loaders. A folder made by `make.sh` holds (`figure`, `walk-*`, garments `<outfit>-<layer>-<garment>`).
- Modules, each importable, each with its own quick test under `if __name__ == '__main__'`:
  - `blender/model.py`: `build(fig_dir, bones_24, *, look='a', cache_dir, frame_start=1) -> dict(objects=[...], body=ob, sole=metres)`. `bones_24` is (F, B, 4, 4) as exported, one per film frame. `sole` = how far the shoes lift the figure off the floor (the caller lifts everything, clothes included).
  - `blender/venue.py`: `build(style='night', length=14) -> dict(cameras={name: ob}, ...)`: runway, set, audience, lights, world.
  - `blender/fabric.py`: `material(stuff: dict, *, name, panel, print_png=None, placed_png=None, paint=None, ...) -> bpy material`.
- GPU has 8 GB and is shared. Run one render or GPU job at a time (`flock <a lock file> <command>`). Tests: 960 px or less on the long side, 64 samples or less, under a minute.
