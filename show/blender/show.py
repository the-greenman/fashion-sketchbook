"""Puts an outfit of a notebook on the runway and photographs or films it.

    blender -b -P show/blender/show.py -- <folder> --outfit 0 --camera front --frames 40-160 --out film/a_ [--quality film] [--size 1920x1080]
    blender -b -P show/blender/show.py -- <folder> --outfit 0 --shots shots.json        several shots with one scene, which saves building it again

A shot is {"camera", "frames": "40-160" or "215" or "pose-12 turn+40", "out", "quality": draft|film|still, "size": "1920x1080", "step": 1, "lens"?}.
Frame n is film frame n, counted from 0, at 24 a second: the same number as in <outfit>-cloth.npz.
"""
import argparse, json, os, sys, time
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as c


def stage(folder, which=0, look=None, style='night', cache=None):
    """Everything but the pictures: the set, the model, her clothes. Gives what `shoot` needs."""
    import fabric, model, venue
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = 24; t = time.time()
    O = json.load(open(f'{folder}/show.json'))['outfits']; i = int(which) if str(which).isdigit() and len(str(which)) < 3 else next(k for k, x in enumerate(O) if x['id'] == which); o = O[i]
    cache = os.path.abspath(cache or f'{folder}/cache-{o["id"]}'); os.makedirs(cache, exist_ok=True); data = os.path.abspath(folder)
    walk, W = c.load(f'{folder}/walk-{o["id"]}'); z = np.load(f'{folder}/{o["id"]}-cloth.npz'); bones = z['bones']; per = walk['fps'] // 24; roots = c.up(W['root'])[::per][:len(bones)]
    v = venue.build(style=style, length=14); print(f'set {time.time() - t:.1f} s'); t = time.time(); look = look or 'abc'[i % 3]
    for n, l in v['lights'].items():  # a deep skin and dark cloth ask for more from the front, low and wide, and more of an edge
        if look == 'b': l.data.energy *= {'face': 2.1, 'fill': 1.6}.get(n, 1.35 if n.startswith('rim') else 1)
    heads = [c.load(f'{data}/{g["file"]}')[0] for g in o['garments']]; tops = [h for h in heads if h['kind'] == 'top' and h['made']['colour'] != 'drawing']; lining = tuple(fabric.linear(min(tops, key=lambda h: h['layer'])['made']['colour']) * .6) if tops else (.018, .018, .020)
    m = model.build(data, bones, look=look, cache_dir=cache, frame_start=0, suit_colour=lining, **model.fit_suit(data, [f'{data}/{g["file"]}' for g in o['garments']])); print(f'model {time.time() - t:.1f} s'); t = time.time()
    lift = bpy.data.objects.new('Lift', None); S.collection.objects.link(lift); lift.location.z = m['sole']; worn = []
    for ob in m['objects']:
        if ob.parent is None: ob.parent = lift
    for k, g in enumerate(o['garments']):
        head, A = c.load(f'{folder}/{g["file"]}'); P = c.up(z[f'g{k}']); ob = c.add_mesh(g['name'], P[0], A['triangles']); path = f'{cache}/{g["file"]}.pc2'; c.write_pc2(path, P)
        fabric.dress(ob, head, A, data, cache); c.play_cache(ob, path, frame_start=0)
        s = ob.modifiers.new('Smooth', 'SUBSURF'); s.levels = 0; s.render_levels = 1; s.boundary_smooth = 'PRESERVE_CORNERS'; fabric.finish(ob); extra = fabric.seams(ob, head, A) or []
        for x in [ob, *extra]:
            if x.parent is None: x.parent = lift
        worn.append(ob)
    print(f'clothes {time.time() - t:.1f} s'); venue.track(v['cameras'], roots + np.array([0, 0, m['sole']]), frame_start=0, marks=venue.marks(walk['names'], bones, m['sole']), tall=float(c.load(f'{data}/figure')[1]['rest'][:, 1].max())); S.frame_start = 0; S.frame_end = len(bones) - 1
    return dict(scene=S, venue=v, model=m, clothes=worn, frames=len(bones), roots=roots, outfit=o, walk=walk, fabric=fabric, venue_module=venue)


def span(frames, walk):
    """'40-160', '215', or told from where she stops and where she turns: 'pose-12 turn+40'."""
    s = str(frames); per = walk['fps'] // 24; m = {'pose': walk['poseAt'] // per, 'turn': walk['turnAt'] // per}
    if s[0].isdigit(): a, _, b = s.partition('-'); return int(a), int(b or a)
    ab = [m[x[:4]] + int(x[4:] or 0) for x in s.split()]; return ab[0], ab[-1]


def shoot(st, shot):
    S, V = st['scene'], st['venue_module']; q = shot.get('quality', 'draft'); V.render_settings(S, q); V.grade(S); S.camera = cam = st['venue']['cameras'][shot['camera']]
    w, h = (int(x) for x in shot.get('size', {'draft': '960x540', 'film': '1920x1080', 'still': '2160x3840'}[q]).split('x')); S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = w, h, 100
    if shot.get('lens'): cam.data.animation_data_clear(); cam.data.lens = shot['lens']
    if 'blur' in shot: S.render.use_motion_blur = shot['blur']  # costs 3 s a frame
    if shot.get('samples'): S.cycles.samples = shot['samples']
    S.render.image_settings.file_format = 'PNG'; st['fabric'].look_through(S); out = os.path.abspath(shot['out']); os.makedirs(os.path.dirname(out), exist_ok=True)
    a, b = span(shot['frames'], st['walk']); t = time.time(); n = 0
    for f in range(a, min(b, st['frames'] - 1) + 1, shot.get('step', 1)):
        S.render.filepath = f'{out}{f:04d}.png'
        if shot.get('resume') and os.path.exists(S.render.filepath): continue
        S.frame_set(f); bpy.ops.render.render(write_still=True); n += 1; print(f'SHOT {shot["camera"]} frame {f} {(time.time() - t) / n:.1f} s each', flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('folder'); p.add_argument('--outfit', default='0'); p.add_argument('--look'); p.add_argument('--style', default='night'); p.add_argument('--shots'); p.add_argument('--camera', default='front'); p.add_argument('--frames', default='215'); p.add_argument('--step', type=int, default=1); p.add_argument('--out', default='out/'); p.add_argument('--quality', default='draft'); p.add_argument('--size'); p.add_argument('--samples', type=int); p.add_argument('--save')
    a = p.parse_args(sys.argv[sys.argv.index('--') + 1:]); st = stage(a.folder, a.outfit, a.look, a.style)
    if a.save: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a.save))
    one = {k: getattr(a, k) for k in ('camera', 'frames', 'out', 'quality', 'size', 'step', 'samples') if getattr(a, k)}
    for shot in json.load(open(a.shots)) if a.shots else [one]: shoot(st, shot)
