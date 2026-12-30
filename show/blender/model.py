"""The person who walks: a grown runway model on the sketchbook's own figure.

public/body.glb has the first 13380 points of MakeHuman's hm08 base mesh, reshaped. Here that reshaping is done again for the points
the figure leaves out (eyes, lashes ...), so MakeHuman's quads, UVs, skins and fitted things all go on her. She always wears a plain
dark one-piece (shoulder to mid-thigh; a cloth part of the body's own surface, so nothing sticks through the clothes over it) and shoes.

    build(fig_dir, bones_24, look='a' | 'b' | 'c', cache_dir=...) -> dict(objects, body, sole)
      suit_top     height (sketchbook metres) of the one-piece's scoop in front, not under SUIT_LOW; below 1.58 it has no straps. Only go under
                   the default (1.605, right by itself) when clothes are worn over it
      suit_waist   (low, high) heights between which her waist is bare, for a top and a skirt that leave a little between them
                   both are found for a set of clothes by fit_suit(fig_dir, [garment packs]) -> dict to pass on
      suit_colour  linear rgb of its cloth, for when it should go with what is worn over it

Everything that is returned may be moved, or hung on a parent. Skin and shoes move by .pc2; what is fixed to the head (eyes, lashes,
brows, hair) by a geometry-nodes transform that follows a small hidden empty, 'Model head'.

What is downloaded (only read, never run), under assets/model/, all of it CC0 1.0:
  mpfb2/r      https://github.com/makehumancommunity/mpfb2 , src/mpfb/data: base mesh, targets, weights, UV regions (LICENSE.ASSETS.md)
  system/      https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip :
               skins, eyes, eyebrows, eyelashes
  skins01/     https://files2.makehumancommunity.org/asset_packs/skins01/skins01_cc0.zip : 'light skin female bronze' by MargaretToigo
  shoes01/     https://files2.makehumancommunity.org/asset_packs/shoes01/shoes01_cc0.zip : ankle boots by MargaretToigo
"""
import gzip, json, math, os, sys, zipfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path: sys.path.insert(0, HERE)
import common

ASSETS = os.environ.get('SHOW_MODEL_ASSETS', os.path.normpath(os.path.join(HERE, '../../../assets/model')))
DATA = f'{ASSETS}/mpfb2/r/src/mpfb/data/'
N = 13380  # points of the figure

# --- shape ---------------------------------------------------------------------------------------------------------------------------

FACE = {  # a bone structure for the camera, on top of the figure's own face
    'head/head-scale-horiz-decr': .15, 'cheek/@-cheek-bones-incr': .55, 'cheek/@-cheek-volume-decr': .45, 'cheek/@-cheek-inner-decr': .2,
    'mouth/mouth-upperlip-volume-incr': .35, 'mouth/mouth-lowerlip-volume-incr': .35, 'mouth/mouth-upperlip-height-incr': .25, 'mouth/mouth-lowerlip-height-incr': .15,
    'nose/nose-scale-horiz-decr': .25, 'nose/nose-point-width-decr': .3, 'chin/chin-jaw-drop-decr': .1, 'neck/neck-double-decr': .4,
    'ears/@-ear-wing-decr': .9, 'ears/@-ear-scale-decr': .25, 'eyes/@-eye-corner2-up': .3, 'eyes/@-eye-height2-decr': .25, 'eyes/@-eye-height1-decr': .15, 'eyebrows/eyebrows-angle-up': .25}


UNITS = {'blink': ('eye-left-closure', 'eye-right-closure'), 'narrow': ('eye-left-slit', 'eye-right-slit'), 'brows': ('eyebrows-left-up', 'eyebrows-right-up'), 'frown': ('eyebrows-left-down', 'eyebrows-right-down'),
         'smile': ('mouth-corner-puller',), 'press': ('mouth-compression',), 'part': ('mouth-open',), 'nostrils': ('nose-left-dilatation', 'nose-right-dilatation')}


def _living(head, F, seed=5):
    """What a face does on its own, frame by frame at 24 a second: {unit: (F,) shares}, and how far the eyes turn in the head (yaw, pitch; radians)."""
    def smooth(x, sd):  # Blender's Python has no scipy
        k = np.exp(-.5 * (np.arange(-3 * sd, 3 * sd + 1) / sd) ** 2); k /= k.sum(); y = np.pad(x, [(3 * sd, 3 * sd)] + [(0, 0)] * (x.ndim - 1), 'edge'); return np.apply_along_axis(lambda c: np.convolve(c, k, 'valid'), 0, y)
    rng = np.random.default_rng(seed); t = np.arange(F) / 24; f = head[:, :3, 2]; yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); pitch = np.arcsin(np.clip(f[:, 1], -1, 1)); lead = np.minimum(np.arange(F) + 4, F - 1)
    # the eyes stay on what she looks at while the head bobs, and get to a new thing before the head does
    ey, ep = smooth(yaw, 9)[lead] - yaw, smooth(pitch, 14) * .3 - pitch - .02; dart = np.zeros((F, 2)); at = 0
    while at < F: n = int(rng.uniform(10, 34)); dart[at:at + n] = rng.normal(0, (.022, .012)); at += n
    soft = lambda x, m: m * np.tanh(x / m); ey, ep = soft(ey + dart[:, 0], .19), soft(ep + dart[:, 1], .11)  # further than this the ball, moved in a straight line, would swell out of its lids; the head does the rest
    blink = np.zeros(F); shape = np.array([.45, 1, 1, .6, .25, .08]); quick = np.abs(np.gradient(smooth(yaw, 3))) * 24; at = int(rng.uniform(20, 40))
    while at < F - 8: blink[at:at + 6] = np.maximum(blink[at:at + 6], shape); at += int(rng.uniform(38, 84))
    for i in np.flatnonzero((quick[1:] > 1.) & (quick[:-1] <= 1.)): blink[i:i + 6] = np.maximum(blink[i:i + 6], shape[:max(0, min(6, F - i))])  # a turn of the head brings one
    wave = lambda period, phase: .5 + .5 * np.sin(2 * np.pi * (t / period + phase)); still = np.clip(1.6 - np.linalg.norm(np.gradient(smooth(head[:, :3, 3], 8), axis=0), axis=1) * 24 / .35, 0, 1); still = smooth(still, 8)
    return dict(blink=blink, narrow=.02 + .06 * wave(4.7, .1), brows=.16 + .14 * still * wave(2.9, .3), frown=0 * still, smile=.10 + .16 * still, press=.10 + .10 * wave(6.1, .6) * (1 - still), part=.012 * wave(3.4, .2), nostrils=.25 * wave(3.4, 0.)), ey, ep


def _targets(shape, pos=None, d=None):
    for name, w in shape.items():
        for n in ([name.replace('@', s) for s in 'lr'] if '@' in name else [name]):
            with gzip.open(f'{DATA}targets/{n}.target.gz', 'rt') as f:
                a = np.array([l.split()[:4] for l in f if l.strip() and l[0] != '#'], np.float64).reshape(-1, 4)
            pos[a[:, 0].astype(int)] += w * a[:, 1:]
    return pos


def _obj(lines):
    """An .obj: points, uvs, faces as (points, uvs) with triangles closed on themselves, and each face's group."""
    v, vt, f, ft, g, now = [], [], [], [], [], ''
    for l in lines:
        t = l.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': now = t[1] if len(t) > 1 else ''
        elif t[0] == 'f':
            c = [s.split('/') for s in t[1:]]
            f.append([int(s[0]) - 1 for s in c]); ft.append([int(s[1]) - 1 if len(s) > 1 and s[1] else 0 for s in c]); g.append(now)
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), f, ft, g


def _real(fig, names, face, body):
    import person; pos, vt, f, ft, g = _obj(open(DATA + '3dobjs/base.obj')); P, joint = person.shape(body, sys.modules[__name__]); B = len(names); W = np.zeros((len(P), B), np.float32); h = names.index('head')
    for n, l in json.load(open(DATA + 'rigs/standard/weights.game_engine.json'))['weights'].items():
        if n in names and l: a = np.array(l); W[a[:, 0].astype(int), names.index(n)] = a[:, 1]
    W[W.sum(1) < 1e-6, h] = 1; W /= W.sum(1, keepdims=True); W[:N] = 0; np.add.at(W, (np.repeat(np.arange(N), 4), fig['skinIndex'].ravel()), fig['skinWeight'].ravel())
    d = _targets(face, np.zeros_like(P)) * .1; d -= joint('head', X=d); P[:N] = fig['rest']; R = P + d * np.clip(W[:, h:h + 1] * 1.15, 0, 1); units = {}
    for k, l in UNITS.items():
        d = np.zeros_like(P)
        for n in l:
            for r in ('african', 'asian', 'caucasian'): _targets({f'expression/units/{r}/{n}': 1 / 3}, d)
        units[k] = (d * .1).astype(np.float32)
    skin = [i for i in range(len(f)) if g[i] == 'body']; order = np.full(len(f), -1); order[skin] = np.arange(len(skin)); scalp = np.array([int(k) for k in json.load(gzip.open(f'{DATA}uv_layers/scalp_solid.json.gz')) if int(k) < len(f) and g[int(k)] == 'body'])
    return dict(units=units, P=R, W=W, quads=np.array([f[i] for i in skin]), uv=vt[np.array([ft[i] for i in skin])], parts={'scalp': order[scalp]})


def _base(fig, names, face=FACE, body=None):
    """Every point of the base mesh in the figure's rest shape (metres, y up), all points' bone weights, quads, uvs, regions.
    `body`: the targets of a real person (person.py), when size.py has put one in the drawn figure's place; `face` is then hers."""
    if body: return _real(fig, names, face, body)
    pos, vt, f, ft, g = _obj(open(DATA + '3dobjs/base.obj'))
    M, K = 'macrodetails/', 'female-young-averagemuscle-'
    _targets({**{f'{M}{r}-female-young': 1 / 3 for r in ('african', 'asian', 'caucasian')}, f'{M}universal-{K}averageweight': .45, f'{M}universal-{K}minweight': .55,
              f'{M}proportions/{K}averageweight-idealproportions': .8, f'{M}height/{K}averageweight-maxheight': .35, 'legs/upperlegs-height-incr': 1,
              'legs/lowerlegs-height-incr': 1, 'head/head-oval': .8, 'chin/chin-width-decr': .8, 'chin/chin-triangle': .5}, pos)
    low = pos[:N, 1].min(); P = (pos - [0, low, 0]) * .1; Q = (_targets(face, pos.copy()) - [0, low, 0]) * .1
    cubes = {}
    for q, n in zip(f, g):
        if n.startswith('joint-'): cubes.setdefault(n, set()).update(q)
    rig = json.load(open(DATA + 'rigs/standard/rig.game_engine.json'))
    def joint(e):
        s = e['strategy']; ids = sorted(cubes[e['cube_name']]) if s == 'CUBE' else [e['vertex_index']] if s == 'VERTEX' else e['vertex_indices']
        return P[ids].mean(0)
    B = len(names); was = np.zeros((B, 3)); S = np.zeros((B, 3, 3))
    for i, n in enumerate(names):
        if n != 'Root': was[i] = joint(rig[n]['head'])
        if n == 'head': S[i] = np.diag([1.04, 1.07, 1])
        elif not any(k in n for k in ('arm', 'hand', 'index', 'middle', 'pinky', 'ring', 'thumb', 'thigh', 'calf')): S[i] = np.diag([.8, 1, .8])
        else: u = joint(rig[n]['tail']) - was[i]; u /= np.linalg.norm(u); S[i] = .2 * np.outer(u, u) + .8 * np.eye(3)
    heads = -np.swapaxes(fig['bind'], 1, 2)[:, :3, 3]
    W = np.zeros((len(pos), B), np.float32)
    for n, l in json.load(open(DATA + 'rigs/standard/weights.game_engine.json'))['weights'].items():
        if n in names and l: a = np.array(l); W[a[:, 0].astype(int), names.index(n)] = a[:, 1]
    bare = W.sum(1) < 1e-6; W[bare, names.index('head')] = 1; W /= W.sum(1, keepdims=True)
    W[:N] = 0; np.add.at(W, (np.repeat(np.arange(N), 4), fig['skinIndex'].ravel()), fig['skinWeight'].ravel())
    carry = lambda X: np.einsum('vb,bvi->vi', W, np.stack([(X - was[b]) @ S[b].T + heads[b] for b in range(B)]))
    R, was_there = carry(Q), carry(P); units = {}  # what her face can do, each as a move of every point
    for k, l in UNITS.items():
        d = np.zeros_like(pos)
        for n in l:
            for r in ('african', 'asian', 'caucasian'): _targets({f'expression/units/{r}/{n}': 1 / 3}, d)
        units[k] = (carry(Q + d * .1) - R).astype(np.float32)
    R[:N] += fig['rest'] - was_there[:N]  # the figure's own shoulders
    body = [i for i in range(len(f)) if g[i] == 'body']
    q = np.array([f[i] for i in body]); qt = np.array([ft[i] for i in body])
    part = {}
    for n in ('scalp_solid',):
        part[n[:-6]] = np.array([int(k) for k in json.load(gzip.open(f'{DATA}uv_layers/{n}.json.gz')) if int(k) < len(f) and g[int(k)] == 'body'])
    order = np.full(len(f), -1); order[body] = np.arange(len(body))
    return dict(units=units, P=R, W=W, quads=q, uv=vt[qt], parts={k: order[v] for k, v in part.items()})


def _round(P, quads, mask, times, push=.6):
    """Smooth the points under a mask (0..1) by their neighbours, without shrinking much."""
    e = np.concatenate([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    n = np.maximum(np.bincount(e[:, 0], minlength=len(P)), 1)[:, None]; P = P.copy()
    for _ in range(times):
        for k in (push, -push * .9): P += k * mask[:, None] * (np.stack([np.bincount(e[:, 0], P[e[:, 1], c], len(P)) for c in range(P.shape[1])], 1) / n - P)
    return P


def _spread(values, quads, times):
    e = np.concatenate([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    n = np.maximum(np.bincount(e[:, 0], minlength=len(values)), 1)
    for _ in range(times): values = .5 * values + .5 * np.bincount(e[:, 0], values[e[:, 1]], len(values)) / n
    return values


# --- MakeHuman's fitted things -------------------------------------------------------------------------------------------------------

def _pack(name):
    """An asset pack, unpacked once next to its zip (only plain data files)."""
    to = f'{ASSETS}/{name}/files'
    if not os.path.isdir(to):
        z = zipfile.ZipFile(next(os.path.join(ASSETS, name, f) for f in sorted(os.listdir(f'{ASSETS}/{name}')) if f.endswith('.zip'))); tmp = to + f'.{os.getpid()}'
        z.extractall(tmp, [m for m in z.namelist() if '..' not in m and not m.startswith('/') and m.lower().endswith(('.png', '.jpg', '.jpeg', '.obj', '.mhclo', '.mhmat', '.md', '.txt'))])
        try: os.rename(tmp, to)
        except OSError: pass
    return to


def _find(pack, tail):
    for d, _, fs in os.walk(_pack(pack)):
        for f in fs:
            if os.path.join(d, f).endswith(tail): return os.path.join(d, f)
    raise FileNotFoundError(tail)


def _proxy(path, base):
    """A .mhclo put on the figure: its points at rest, their bone weights, its faces and uvs."""
    rows, scale, objf, on = [], [None] * 3, None, False
    for l in open(path, errors='replace'):
        t = l.split()
        if not t or t[0][0] == '#': continue
        if t[0] == 'obj_file': objf = t[1]
        elif t[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3]))
        elif t[0] == 'verts': on = True
        elif on and t[0].lstrip('-').isdigit():
            n = [float(x) for x in t]; rows.append([n[0]] * 3 + [1, 0, 0, 0, 0, 0] if len(n) == 1 else n[:9])
        elif on: on = False
    r = np.array(rows); i = r[:, :3].astype(int); w = r[:, 3:6]; P = base['P']
    k = np.array([abs(P[s[0], a] - P[s[1], a]) / s[2] if s else .1 for a, s in enumerate(scale)])
    X = np.einsum('vk,vki->vi', w, P[i]) + r[:, 6:9] * k; W = np.einsum('vk,vkb->vb', np.clip(w, 0, None), base['W'][i]); W /= W.sum(1, keepdims=True)
    _, vt, f, ft, _ = _obj(open(os.path.join(os.path.dirname(path), objf), errors='replace'))
    return X, W, f, ft, vt


# --- into Blender --------------------------------------------------------------------------------------------------------------------

def _hands(M, names, heads, much=.72):
    """Fingers let go: part of the way from the walk's own to a loose, closed curl. M: rest -> now, row-major, y up."""
    M = M.astype(np.float64).copy(); at = lambda n: heads[names.index(n)]
    def turn(axis, a):
        x, y, z = axis; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
    def turns(axis, a): x, y, z = axis; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); a = np.asarray(a)[:, None, None]; return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
    now = np.arange(len(M)) / 24; hum = lambda p, o: np.sin(2 * np.pi * (now / p + o)) * .6 + np.sin(2 * np.pi * (now / (p * .43) + 2.3 * o)) * .4  # no hand keeps still
    for s in 'lr':
        h = names.index(f'hand_{s}'); along = at(f'middle_01_{s}') - at(f'hand_{s}'); along /= np.linalg.norm(along)
        wide = at(f'pinky_01_{s}') - at(f'index_01_{s}'); wide -= along * (wide @ along); wide /= np.linalg.norm(wide); palm = np.cross(along, wide) * (1 if s == 'l' else -1)
        if palm @ (at(f'thumb_03_{s}') - at(f'thumb_01_{s}')) < 0: palm = -palm  # the thumb lies toward the palm
        for j, f in enumerate(('index', 'middle', 'ring', 'pinky')):
            d = at(f'{f}_02_{s}') - at(f'{f}_01_{s}'); d /= np.linalg.norm(d); side = d @ wide; to = (-.05 + .035 * j) * .6; G = np.eye(3); loose = 1 + .45 * hum(3.1, .37 * (s == 'l')) + .22 * hum(1.9, .21 * j + .5 * (s == 'l'))
            fan = turn(np.cross(along, wide), math.asin(np.clip(to, -1, 1)) - math.asin(np.clip(side, -1, 1))); ax = np.cross(along, palm)
            up = names.index(f'hand_{s}'); own = M[:, h, :3, :3]
            for k, a in ((1, 14 + 4 * j), (2, 24 + 4 * j), (3, 16 + 2 * j)):
                i = names.index(f'{f}_0{k}_{s}'); G = G @ turns(ax, math.radians(a) * loose) @ (fan if k == 1 else np.eye(3)); want = own @ G; Rm = (1 - much) * M[:, i, :3, :3] + much * want
                u, _, v = np.linalg.svd(Rm); Rm = u @ v; p = at(f'{f}_0{k}_{s}'); joint = np.einsum('fij,j->fi', M[:, up, :3, :3], p) + M[:, up, :3, 3]
                M[:, i, :3, :3] = Rm; M[:, i, :3, 3] = joint - np.einsum('fij,j->fi', Rm, p); up = i
        out = at(f'thumb_02_{s}') - at(f'thumb_01_{s}'); out /= np.linalg.norm(out); G = np.eye(3); up = h  # the thumb comes in beside the palm
        to = out * .55 + along * .55 + palm * .12; to /= np.linalg.norm(to); ax = np.cross(out, to); a = math.asin(min(1., np.linalg.norm(ax))); ax /= np.linalg.norm(ax)
        for k, b in ((1, a), (2, -.10), (3, .22)):
            i = names.index(f'thumb_0{k}_{s}'); G = G @ turn(ax, b); Rm = .3 * M[:, i, :3, :3] + .7 * own @ G; u, _, v = np.linalg.svd(Rm); Rm = u @ v; p = at(f'thumb_0{k}_{s}')
            joint = np.einsum('fij,j->fi', M[:, up, :3, :3], p) + M[:, up, :3, 3]; M[:, i, :3, :3] = Rm; M[:, i, :3, 3] = joint - np.einsum('fij,j->fi', Rm, p); up = i
    return M


def _mesh(name, P, f, uv=None):
    """Points y up at rest; faces of any number of corners; uv per face corner."""
    import bpy
    me = bpy.data.meshes.new(name); me.from_pydata(common.up(P).tolist(), [], [list(map(int, q)) for q in f])
    if uv is not None: me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def _attr(ob, name, values, kind='FLOAT'):
    a = ob.data.attributes.new(name, kind, 'POINT'); a.data.foreach_set('vector' if kind == 'FLOAT_VECTOR' else 'value', np.asarray(values, np.float32).ravel())


def _move(P, W, M):
    """Points by dense bone weights and row-major y-up matrices (F, B, 4, 4) -> (F, N, 3) in Blender's world."""
    use = np.nonzero(W.max(0) > 1e-5)[0]; H = np.concatenate([P, np.ones((len(P), 1))], 1).astype(np.float32); out = np.zeros((len(M), len(P), 3), np.float32)
    for b in use:
        v = np.nonzero(W[:, b] > 1e-5)[0]; out[:, v] += W[v, b][None, :, None] * np.einsum('fij,vj->fvi', M[:, b, :3].astype(np.float32), H[v], optimize=True)
    return common.up(out)


def _keys(ob, keys, frame_start):
    """Shapes an object goes to, each by its share at every frame: {name: (points, (F,) shares)}, points y up."""
    import bpy
    if not keys: return
    ob.shape_key_add(name='Basis'); K = ob.data.shape_keys; K.animation_data_create(); K.animation_data.action = bpy.data.actions.new(ob.name + ' face')
    for n, (Y, share) in keys.items():
        b = ob.shape_key_add(name=n, from_mix=False); b.slider_min, b.slider_max = -5, 5; b.data.foreach_set('co', common.up(Y).astype(np.float32).ravel()); fc = K.animation_data.action.fcurve_ensure_for_datablock(K, f'key_blocks["{n}"].value'); fc.keyframe_points.add(len(share))
        fc.keyframe_points.foreach_set('co', np.stack([np.arange(len(share)) + frame_start, share], 1).ravel()); fc.keyframe_points.foreach_set('interpolation', np.ones(len(share), np.int32)); fc.update()


def _sub(ob, view, render):
    m = ob.modifiers.new('Smooth', 'SUBSURF'); m.levels = view; m.render_levels = render; m.use_limit_surface = False; return m


def _follow(ob, empty):
    """Move an object's shape with an empty, leaving the object's own place to whoever puts it on stage."""
    import bpy
    t = bpy.data.node_groups.get('Follow head')
    if not t or t.get('of') != empty.name:
        t = bpy.data.node_groups.new('Follow head', 'GeometryNodeTree'); t['of'] = empty.name
        t.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
        a, z, o, x = (t.nodes.new(n) for n in ('NodeGroupInput', 'NodeGroupOutput', 'GeometryNodeObjectInfo', 'GeometryNodeTransform'))
        o.transform_space = 'ORIGINAL'; o.inputs['Object'].default_value = empty
        t.links.new(a.outputs[0], x.inputs[0]); t.links.new(o.outputs['Location'], x.inputs['Translation']); t.links.new(o.outputs['Rotation'], x.inputs['Rotation']); t.links.new(x.outputs[0], z.inputs[0])
    m = ob.modifiers.new('Follow head', 'NODES'); m.node_group = t; return m


# --- surfaces ------------------------------------------------------------------------------------------------------------------------

class _Tree:
    def __init__(s, name):
        import bpy
        s.m = bpy.data.materials.new(name)
        try: s.m.use_nodes = True
        except Exception: pass
        s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new('ShaderNodeOutputMaterial')
    def __call__(s, kind, _out=0, _set=None, **inputs):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in (_set or {}).items(): setattr(n, k, v)
        for k, v in inputs.items():
            if k[0] == '_': i = n.inputs[int(k[1:])]
            else: i = n.inputs[k.replace('_', ' ')]
            if hasattr(v, 'is_output'): s.t.links.new(v, i)
            else: i.default_value = v
        return n.outputs[_out]
    def math(s, op, a, b=0., c=0., clamp=False): return s('Math', _set=dict(operation=op, use_clamp=clamp), _0=a, _1=b, _2=c)
    def ramp(s, x, a, b, lo=0., hi=1.): return s('MapRange', _set=dict(interpolation_type='SMOOTHSTEP'), Value=x, From_Min=a, From_Max=b, To_Min=lo, To_Max=hi)
    def attr(s, name, vec=False): return s('Attribute', _out='Vector' if vec else 'Fac', _set=dict(attribute_name=name))
    def mix(s, f, a, b, kind='MIX'): return s('Mix', _out=2, _set=dict(data_type='RGBA', blend_type=kind, clamp_factor=True), _0=f, _6=a, _7=b)
    def end(s, sh): s.t.links.new(sh, s.out.inputs[0]); return s.m


def _image(path, data=False):
    import bpy
    im = bpy.data.images.load(path, check_existing=True)
    if data: im.colorspace_settings.name = 'Non-Color'
    return im


LOOKS = {
    'a': dict(face={'macrodetails/caucasian-female-young': .55, 'macrodetails/african-female-young': -.3, 'macrodetails/asian-female-young': -.25, 'head/head-oval': .35, 'chin/chin-width-decr': .25, 'eyes/@-eye-scale-incr': .2, 'mouth/mouth-angles-up': .35, 'mouth/mouth-lowerlip-volume-incr': .25, 'mouth/mouth-upperlip-volume-incr': .2, 'eyebrows/eyebrows-trans-up': .3, 'nose/nose-scale-horiz-decr': .15}, skin=('skins01', 'young_lightskinned_female_diffuse_Bronze.png'), tone=(1., .99, .97, 1), value=.74, sat=.86, flush=(.95, .72, .68, 1), lid=(.62, .47, .42, 1), rough=.46, lip=(.42, .13, .11, 1), hair=(.030, .014, .008, 1), style='side', eye='brownlight', iris=.72),
    'b': dict(face={'macrodetails/african-female-young': .55, 'macrodetails/caucasian-female-young': -.3, 'macrodetails/asian-female-young': -.25, 'head/head-oval': .55, 'chin/chin-width-decr': .5, 'chin/chin-jaw-drop-decr': .2, 'eyes/@-eye-scale-incr': .3, 'mouth/mouth-angles-up': .4, 'mouth/mouth-scale-horiz-decr': .25, 'eyebrows/eyebrows-trans-up': .5, 'nose/nose-scale-horiz-decr': .3, 'cheek/@-cheek-bones-incr': .2}, skin=('system', 'young_darkskinned_female_diffuse.png'), tone=(1., .95, .92, 1), value=1.08, sat=.80, flush=(.72, .62, .6, 1), lid=(.6, .5, .48, 1), rough=.56, shine=.24, lip=(.16, .045, .04, 1), hair=(.006, .005, .005, 1), style='crop', eye='brown', iris=.85),
    'c': dict(face={'macrodetails/asian-female-young': .55, 'macrodetails/caucasian-female-young': -.25, 'macrodetails/african-female-young': -.3}, skin=('system', 'young_lightskinned_female_diffuse3.png'), tone=(1., .96, .93, 1), value=.78, sat=.84, flush=(.96, .76, .72, 1), lid=(.62, .47, .42, 1), rough=.45, lip=(.40, .10, .09, 1), hair=(.007, .006, .007, 1), style='parted', eye='brown', iris=.85),
}


SUIT_LOW = 1.50  # no neckline goes under this in the middle; over the bust itself (fullest at 1.56) it stays at 1.594 or more


def _suit(t, top, waist=None):
    """How far inside the one-piece's edge a point of the skin lies (metres, about): a scoop in front, narrow straps, open arms, legs to mid-thigh."""
    n, k = t.t.nodes.new('ShaderNodeSeparateXYZ'), t.t.nodes.new('ShaderNodeSeparateXYZ')  # from uv maps: those are smoothed with the skin, so the edge runs clean
    t.t.links.new(t('UVMap', _set=dict(uv_map='rest xy')), n.inputs[0]); t.t.links.new(t('UVMap', _set=dict(uv_map='rest z')), k.inputs[0]); x, y, z = t.math('ABSOLUTE', n.outputs[0]), n.outputs[1], k.outputs[0]
    low = lambda a, b: t.math('MINIMUM', a, b); sub = lambda a, b: t.math('SUBTRACT', a, b)
    rise = t.math('MULTIPLY', t.math('POWER', t.math('DIVIDE', x, .096), 8.), .15); neck = t.math('MULTIPLY', sub(t.math('MAXIMUM', t.math('ADD', t.ramp(z, -.02, .04, 1.585, top), rise), t.math('MULTIPLY', t.ramp(x, .044, .086, SUIT_LOW, 1.612), t.ramp(z, -.02, .02))), y), .5)
    arm = t.math('ADD', t.math('MINIMUM', t.math('MULTIPLY', t.math('MAXIMUM', sub(1.655, y), 0.), .55), .09), .120)
    d = low(low(sub(y, .86), sub(1.765, y)), low(neck, sub(arm, x)))
    if top < 1.58: d = low(d, sub(1.594, y))  # under an open neckline it goes without straps, and ends just over the bust
    return low(d, sub(t.math('ABSOLUTE', sub(y, sum(waist) / 2)), (waist[1] - waist[0]) / 2)) if waist else d


def _skin(L, path, suit_top, colour, waist):
    t = _Tree('Model skin'); at = t.attr('at', True); suit = _suit(t, suit_top, waist); flush = t.attr('flush'); scalp = t.attr('scalp')
    col = t('TexImage', _set=dict(image=_image(path), interpolation='Cubic'))
    col = t('HueSaturation', Saturation=L['sat'], Value=L['value'], Color=col); col = t.mix(1., col, L['tone'], 'MULTIPLY')
    mott = t('TexNoise', Vector=at, Scale=11., Detail=6., Roughness=.6); col = t.mix(1., col, t('CombineColor', Red=t.ramp(mott, .3, .7, .90, 1.05), Green=t.ramp(mott, .3, .7, .84, 1.07), Blue=t.ramp(mott, .3, .7, .83, 1.07)), 'MULTIPLY')
    col = t.mix(t.math('MULTIPLY', flush, .75), col, L['flush'], 'MULTIPLY')
    blotch = t('TexNoise', Vector=at, Scale=38., Detail=4.); col = t.mix(1., col, t('Combine' + 'Color', Red=1., Green=t.ramp(blotch, .3, .7, .94, 1.05), Blue=t.ramp(blotch, .3, .7, .93, 1.05)), 'MULTIPLY')
    mask = lambda n: t('TexImage', _set=dict(image=_image(f'{DATA}textures/mpfb_{n}.jpg', True))); lip, nail = mask('lips'), mask('fingernails'); col = t.mix(t.math('MULTIPLY', mask('eyelids'), .8), col, L['lid'], 'MULTIPLY'); col = t.mix(t.math('MULTIPLY', lip, .45), col, L['lip'])
    fine = t('TexNoise', Vector=at, Scale=900., Detail=2.); root = t.ramp(t.math('ADD', scalp, t.math('MULTIPLY', t.math('SUBTRACT', fine, .5), .018)), .004, .030)
    col = t.mix(t.math('MULTIPLY', root, .9), col, L['hair'])
    pore = t('TexVoronoi', _set=dict(feature='F1'), Vector=at, Scale=1500.); crease = t('TexVoronoi', _set=dict(feature='DISTANCE_TO_EDGE'), Vector=at, Scale=650.)
    skinf = t('TexNoise', Vector=at, Scale=260., Detail=4., Roughness=.65); h = t.math('ADD', t.ramp(pore, .0, .45), t.math('MULTIPLY', t.ramp(crease, 0., .12), .5))
    bump = t('Bump', Strength=.3, Distance=.0002, Height=h, Normal=t('Bump', Strength=.3, Distance=.0009, Height=skinf))
    rough = t.math('ADD', t.ramp(t('TexNoise', Vector=at, Scale=70., Detail=8., Roughness=.7), .32, .68, -.1, .1), L['rough']); rough = t.math('SUBTRACT', rough, t.math('MULTIPLY', t.math('MAXIMUM', lip, nail), .14))
    skin = t('BsdfPrincipled', _set=dict(subsurface_method='RANDOM_WALK_SKIN'), Base_Color=col, Roughness=rough, IOR=1.4, Normal=bump, Specular_IOR_Level=L.get('shine', .38), Subsurface_Weight=1., Subsurface_Radius=(1., .35, .18), Subsurface_Scale=.0035, Subsurface_Anisotropy=.8)
    weave = t('TexNoise', Vector=at, Scale=1400., Detail=1.); edge = t.ramp(suit, .0, .003)
    cloth = t('BsdfPrincipled', Base_Color=colour, Roughness=.85, Specular_IOR_Level=.2, Sheen_Weight=.12, Sheen_Roughness=.5, Normal=t('Bump', Strength=.4, Distance=.0004, Height=t.math('ADD', edge, t.math('MULTIPLY', weave, .3))))
    return t.end(t('MixShader', _0=t.math('GREATER_THAN', suit, 0.), _1=skin, _2=cloth))


def _alpha(name, path, tint=None, rough=.6):
    t = _Tree(name); n = t.t.nodes.new('ShaderNodeTexImage'); n.image = _image(path)
    s = t('BsdfPrincipled', Base_Color=tint or n.outputs[0], Roughness=rough, Alpha=n.outputs[1]); return t.end(s)


def _eyes(path, L):
    t = _Tree('Model eyes'); c = t('HueSaturation', Saturation=.8, Value=L['iris'], Color=t('Gamma', Gamma=1., Color=t('TexImage', _set=dict(image=_image(path)))))
    return t.end(t('BsdfPrincipled', Base_Color=c, Roughness=.35, Coat_Weight=1., Coat_Roughness=.02, Coat_IOR=1.376, Subsurface_Weight=.3, Subsurface_Scale=.002))


def _strands(name, colour, rough=.40):
    t = _Tree(name); s = t.t.nodes.new('ShaderNodeBsdfHairPrincipled'); s.model = 'CHIANG'; s.parametrization = 'COLOR'
    tint = t.t.nodes.new('ShaderNodeHairInfo'); t.t.links.new(t.mix(t.ramp(tint.outputs['Random'], 0., 1., 0., .75), colour, tuple(np.array(colour) * [2.4, 2.1, 1.9, 1])), s.inputs['Color'])
    for k, v in { 'Roughness': rough, 'Radial Roughness': .5, 'Coat': 0., 'IOR': 1.38, 'Random Roughness': .3}.items(): s.inputs[k].default_value = v
    
    # half of it plain: under a hard spot from above, strands alone burn out to white
    soft = t('BsdfPrincipled', Base_Color=s.inputs['Color'].links[0].from_socket, Roughness=.6, Specular_IOR_Level=.05)
    return t.end(t('MixShader', _0=.35, _1=soft, _2=s.outputs[0]))


def _leather():
    t = _Tree('Model shoes'); at = t.attr('at', True); grain = t('TexVoronoi', _set=dict(feature='DISTANCE_TO_EDGE'), Vector=at, Scale=900.)
    crease = t('TexNoise', Vector=t('VectorMath', _set=dict(operation='MULTIPLY'), _0=at, _1=(1., 2.2, 3.)), Scale=26., Detail=5., Distortion=.8)
    n = t('Bump', Strength=.35, Distance=.0003, Height=t.ramp(grain, 0., .15), Normal=t('Bump', Strength=.5, Distance=.0012, Height=crease))
    return t.end(t('BsdfPrincipled', Base_Color=t.mix(crease, (.007, .007, .008, 1), (.02, .019, .019, 1)), Roughness=t.ramp(crease, .3, .7, .46, .64), Specular_IOR_Level=.2, Normal=n))


# --- the one-piece, hair, shoes ------------------------------------------------------------------------------------------------------

def _flush(P, W, names, heads):
    """Where blood shows a little: knees, elbows, knuckles, heels of the hands (0..1)."""
    out = np.zeros(len(P))
    for n, r, to in [('calf_l', .05, (0, 0, .045)), ('calf_r', .05, (0, 0, .045)), ('lowerarm_l', .035, (0, 0, -.03)), ('lowerarm_r', .035, (0, 0, -.03))] + [
            (f'{f}_0{k}_{s}', .009, (0, 0, 0)) for f in ('index', 'middle', 'ring', 'pinky') for k in (1, 2, 3) for s in 'lr']:
        out = np.maximum(out, np.exp(-((P - heads[names.index(n)] - to) ** 2).sum(1) / r ** 2))
    return out


def _hairline(P):
    """How far above the hairline (metres) points of the head lie: high over the brow, back at the temples, down before and behind the ears."""
    a = np.degrees(np.abs(np.arctan2(P[:, 0], P[:, 2] - .045)))
    return P[:, 1] - np.interp(a, [0, 20, 38, 52, 64, 74, 86, 100, 118, 145, 180], [1.990, 1.993, 1.990, 1.975, 1.956, 1.936, 1.950, 1.945, 1.900, 1.876, 1.872])


def _curves(name, pts, radius, mat):
    """Hair: pts (S, K, 3) y up at rest, radius (S, K)."""
    import bpy
    S, K, _ = pts.shape; c = bpy.data.hair_curves.new(name); c.add_curves([K] * S)
    c.attributes['position'].data.foreach_set('vector', common.up(pts).astype(np.float32).ravel())
    r = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.asarray(radius, np.float32).ravel())
    c.materials.append(mat); ob = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(ob); return ob


def _hair(style, P, base, mats, rng, ref=None):
    """Strands on the scalp, combed along the skull (great circles about its middle) into a low knot; or cropped close."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    faces = base['quads'][base['parts']['scalp']]; X = P[faces]; v = np.unique(faces); C = np.array([0, P[v, 1].max() - .105, P[v, 2].mean()])
    tree = BVHTree.FromPolygons(P[:N].tolist(), faces.tolist()); U, V = 192, 96
    th = (np.arange(U) / U) * 2 * np.pi; ph = (np.arange(V) + .5) / V * np.pi
    grid = np.full((V, U), np.nan)
    for i, a in enumerate(ph):
        for j, b in enumerate(th):
            d = (math.sin(a) * math.sin(b), math.cos(a), math.sin(a) * math.cos(b)); hit = tree.ray_cast(Vector(C), Vector(d))
            if hit[0] is not None: grid[i, j] = hit[3]
    for _ in range(200):  # beyond the scalp: go on as its edge does
        bad = np.isnan(grid)
        if not bad.any(): break
        s = np.stack([np.roll(grid, 1, 1), np.roll(grid, -1, 1), np.vstack([grid[:1], grid[:-1]]), np.vstack([grid[1:], grid[-1:]])]); ok = ~np.isnan(s)
        grid[bad] = (np.where(ok, s, 0).sum(0) / np.maximum(ok.sum(0), 1) + np.where(ok.any(0), 0, np.nan))[bad]
    for _ in range(6): grid = .5 * grid + .125 * (np.roll(grid, 1, 1) + np.roll(grid, -1, 1) + np.vstack([grid[:1], grid[:-1]]) + np.vstack([grid[1:], grid[-1:]]))
    def R(d):
        a = np.arccos(np.clip(d[..., 1], -1, 1)) / np.pi * V - .5; b = (np.arctan2(d[..., 0], d[..., 2]) / (2 * np.pi)) % 1 * U
        i = np.clip(np.floor(a).astype(int), 0, V - 2); j = np.floor(b).astype(int); fa = np.clip(a - i, 0, 1); fb = b - j; j %= U; k = (j + 1) % U
        return (grid[i, j] * (1 - fb) + grid[i, k] * fb) * (1 - fa) + (grid[i + 1, j] * (1 - fb) + grid[i + 1, k] * fb) * fa
    unit = lambda a: a / np.linalg.norm(a, axis=-1, keepdims=True)
    # roots
    A = .5 * np.linalg.norm(np.cross(X[:, 2] - X[:, 0], X[:, 3] - X[:, 1]), axis=1); S = 46000 if style != 'crop' else 60000
    k = rng.choice(len(X), S, p=A / A.sum()); u, w = rng.random((2, S, 1)); bil = lambda q: (q[:, 0] * (1 - u) + q[:, 1] * u) * (1 - w) + (q[:, 3] * (1 - u) + q[:, 2] * u) * w
    root = bil(X[k]); here = _hairline(root if ref is None else bil(ref[faces][k])); keep = here > .026 * rng.random(S) ** 2.2 - .001 + .003 * np.sin(root[:, 0] * 900)  * np.sin(root[:, 0] * 370 + 1); root, here = root[keep], here[keep]; S = len(root)
    d0 = unit(root - C)
    if style == 'crop':
        K = 7; s = np.linspace(0, 1, K)[None, :, None]; L = (.0045 + .003 * rng.random((S, 1, 1))) * np.clip(here / .02, .25, 1)[:, None, None]
        side = unit(np.cross(d0, unit(rng.normal(size=(S, 3))))); up = np.cross(d0, side); a = s * 5 + rng.random((S, 1, 1)) * 6.28
        p = root[:, None] + d0[:, None] * L * s + (side[:, None] * np.cos(a) + up[:, None] * np.sin(a) - side[:, None] * np.cos(a[:, :1]) - up[:, None] * np.sin(a[:, :1])) * .0011 * s ** .3
        return [_curves('Model hair', p, np.full((S, K), .00006) * np.linspace(1, .6, K), mats)]
    knot = unit(np.array([0, -.50 if style == 'side' else -.62, -1.])); K = 26; s = np.linspace(0, 1, K)[None, :, None]
    goal = unit(knot + rng.normal(size=(S, 3)) * .05)
    part = .30 if style == 'side' else 0.  # down and out from the parting first, then back
    rim = np.clip(1 - here / .03, 0, 1)  # the hairs at the very edge are drawn up a little, not over the face
    mid = unit(np.stack([np.sign(d0[:, 0] - part) * .95, .05 + .75 * rim, .12 - .35 * rim], 1)); fw = np.clip(d0[:, 2] + .55, 0, 1)[:, None] * np.clip(d0[:, 1:2] * 1.6, 0, 1) * .8
    if part: fw = fw * np.where(np.sign(d0[:, :1] - part) * d0[:, :1] < 0, .8, 1.)  # less far where it crosses the crown
    bend = lambda a, b, q: unit(a * (1 - q) + b * q); d = bend(bend(d0[:, None], bend(d0, mid, fw)[:, None], s), bend(bend(d0, mid, fw)[:, None], goal[:, None], s), s)
    # comb lines: strands that lie side by side keep one height
    lane = d0[:, 2] * 3
    comb = .5 + .25 * np.sin(lane * 61 + 1.3 * np.sin(lane * 17)) + .25 * np.sin(lane * 143 + 2)
    lift = (.0004 + .0026 * rng.random(S) + .0030 * comb)[:, None] * np.clip(s[..., 0] * 7, 0, 1) ** .7 + .003 * s[..., 0] ** 3 + (.0055 * np.clip(d0[:, 1], 0, 1) * (.5 + .5 * rng.random(S)))[:, None] * np.sin(np.pi * np.clip(s[..., 0], 0, 1)) ** .8
    r0 = np.linalg.norm(root - C, axis=1)[:, None]; near = np.exp(-s[..., 0] * 14)
    p = C + d * ((R(d) * (1 - near) + r0 * near) + lift)[..., None]
    thin = np.clip(here / .012, .45, 1)[:, None] * (.8 + .4 * rng.random((S, 1)))
    stray = rng.random(S) < .06; a = rng.normal(size=(S, 3)) * .0045; ph2 = rng.random((S, 1)) * 6.28; wave = np.sin(s[..., 0] * 9 + ph2) * s[..., 0] * (1 - s[..., 0]) * 4
    p = p + (stray[:, None] * wave)[..., None] * a[:, None] + d * (stray[:, None] * np.abs(wave) * .0015)[..., None]
    out = [_curves('Model hair', p, .000078 * thin * np.linspace(1, .8, K), mats)]
    # the knot: a twisted rope laid in a coil on the back of the head
    at = C + knot * (R(knot[None])[0] + .012); ex = np.array([1., 0, 0]); ey = unit(np.cross(knot, ex)); T, K = 9000, 70; q = np.linspace(0, 1, K)[None]
    ang = 2 * np.pi * (1.9 * q) + .6; big = .030 * (1 - .72 * q); thick = .0145 * (1 - .12 * q) * np.clip(np.minimum(q * 14 + .5, (1 - q) * 9 + .25), 0, 1)
    rr = np.sqrt(rng.random((T, 1))) * thick; rr = np.where(rng.random((T, 1)) < .7, thick * (.86 + .14 * rng.random((T, 1))), rr); psi = rng.random((T, 1)) * 6.283 + 9. * q
    rr = rr * (1 + .05 * np.sin(psi * 0 + 23 * psi[:, :1])); e = ex * np.cos(ang)[..., None] + ey * np.sin(ang)[..., None]
    p = at + e * (big + rr * np.cos(psi))[..., None] + knot * (rr * np.sin(psi) + .012 * q)[..., None]
    out.append(_curves('Model knot', p, np.full((T, K), .000085), mats)); return out


def _drop(path):
    """The points a fitted thing hides, as its .mhclo lists them."""
    out, on = set(), False
    for l in open(path, errors='replace'):
        t = l.replace('-', ' - ').split()
        if t and t[0] == 'delete_verts': on = True; continue
        if on and t:
            i = 0
            while i < len(t):
                if i + 2 < len(t) and t[i + 1] == '-': out.update(range(int(t[i]), int(t[i + 2]) + 1)); i += 3
                else: out.add(int(t[i])); i += 1
    return out


def fit_suit(fig_dir, garments):
    """Where the one-piece should end so that it stays out of sight, from the clothes as they were sewn (packs, each a path without its ending)."""
    _, fig = common.load(os.path.join(fig_dir, 'figure')); S, rest, tops, spans = fig['positions'], fig.get('ref', fig['rest']), [], []
    for g in garments:
        X = common.load(g)[1]['positions']; X = X[np.linspace(0, len(X) - 1, 12000).astype(int)]
        r = rest[np.concatenate([((S[None] - c[:, None]) ** 2).sum(2).argmin(1) for c in np.array_split(X, 60)])]; r = r[(r[:, 2] > .03) & (np.abs(r[:, 0]) < .11)]
        if not len(r): continue
        mid = r[np.abs(r[:, 0]) < .042, 1]; spans.append((np.percentile(r[:, 1], 2), mid.max() if len(mid) else r[:, 1].max()))
        if len(mid): tops.append(np.percentile(mid, 99) if mid.max() > 1.75 else min(m.max() for m in (r[np.abs(np.abs(r[:, 0]) - x) < .012, 1] for x in (0, .015, .03)) if len(m)))
    top = max(tops, default=0); out = dict(suit_top=float(top) - .018 if top > 1.45 else None); waist = None
    for lo in spans:
        for hi in spans:
            if hi[1] > 1.45 and 1.12 < lo[1] < 1.45 and -.02 < hi[0] - lo[1] < .12: waist = (float(lo[1]) - .035, min(float(hi[0]) + .05, 1.46))
    return dict(out, suit_waist=waist)


def build(fig_dir, bones_24, *, look='a', cache_dir, frame_start=1, suit_top=None, suit_waist=None, suit_colour=(.018, .018, .020)):
    import bpy
    head, fig = common.load(os.path.join(fig_dir, 'figure')); names = head['names']; L = LOOKS[look]; rng = np.random.default_rng(7); os.makedirs(cache_dir, exist_ok=True)
    base = _base(fig, names, L['face'], head['person']) if 'person' in head else _base(fig, names); ref = fig.get('ref', fig['rest']) if 'person' in head else None; P = base['P'][:N]; W = base['W'][:N]; q = base['quads']; M = np.swapaxes(np.asarray(bones_24, np.float32), -1, -2) @ np.swapaxes(fig['bind'], -1, -2)[None]
    heads = -np.swapaxes(fig['bind'], 1, 2)[:, :3, 3]; M = _hands(M, names, heads)
    # cloth lies smooth over a body: no more shape than that under the one-piece
    soft = lambda c, r: np.clip(1.6 - np.linalg.norm((lambda A: np.stack([np.abs(A[:, 0]), A[:, 1], A[:, 2]], 1) - c)(P if ref is None else ref) / r, axis=1) , 0, 1)
    P = _round(P, q, np.maximum(soft((.088, 1.555, .13), (.045, .045, .06)), soft((.1, 1.56, .09), (.05, .05, .05))), 14, .5); P = _round(P, q, soft((.082, 1.478, .078), (.05, .04, .05)), 7, .5)
    P = _round(P, q, np.maximum(soft((0, 1.06, -.05), (.05, .11, .08)), soft((0, .98, .03), (.05, .09, .12))), 26, .5); P = _round(P, q, soft((0, 1.334, .108), (.022, .026, .03)), 10, .5); base['P'][:N] = P
    on = np.zeros(N, bool); on[np.unique(q[base['parts']['scalp']])] = True; scalp = np.where(on, _hairline(P if ref is None else ref), -.05)
    tag = f'{look}-{os.getpid()}'; objects = []; face, eye_yaw, eye_pitch = _living(M[:, names.index('head')].astype(float), len(M))
    def play(ob, X, Wx, name, floor=None):
        path = os.path.join(cache_dir, f'model-{name}-{tag}.pc2'); pts = _move(X, Wx, M)
        if name == 'body':
            for k, share in face.items():
                d = base['units'][k][:N]; v = np.flatnonzero(np.abs(d).max(1) > 1e-6); pts[:, v] += share[:, None, None] * common.up(np.einsum('fij,vj->fvi', M[:, names.index('head'), :3, :3].astype(np.float32), d[v]))
        if floor is not None: pts[..., 2] = np.maximum(pts[..., 2], floor)
        common.write_pc2(path, pts); common.play_cache(ob, path, frame_start); objects.append(ob)
    boot = _find('shoes01', 'toigo_ankle_boots_female.mhclo'); BX, BW, bf, bft, bvt = _proxy(boot, base); worn = _move(BX, BW, M); sole = max(0., -float(np.percentile(worn[..., 2].min(1), 25)))  # what most steps need; the few millimetres a bent toe goes under are pressed flat
    for s in (1, -1):  # a little room at the ankle
        on = BX[:, 0] * s > 0; mid = BX[on & (BX[:, 1] > .13)].mean(0); wide = 1 + .11 * np.clip((BX[on, 1] - .08) / .06, 0, 1); BX[on, 0] = mid[0] + (BX[on, 0] - mid[0]) * wide; BX[on, 2] = mid[2] + (BX[on, 2] - mid[2]) * wide
        on = (P[:, 0] * s > 0) & (P[:, 1] < .15); thin = 1 - .1 * np.clip((.150 - P[on, 1]) / .02, 0, 1); P[on, 0] = mid[0] + (P[on, 0] - mid[0]) * thin; P[on, 2] = mid[2] + (P[on, 2] - mid[2]) * thin
    gone = np.zeros(N, bool); gone[[i for i in _drop(boot) if i < N]] = True; gone &= P[:, 1] < .122; seen = ~gone[q].any(1)
    body = _mesh('Model body', P, q[seen], base['uv'][seen]); play(body, P, W, 'body'); _sub(body, 1, 2)
    for n, v in (('scalp', scalp), ('flush', _flush(P, W, names, heads))): _attr(body, n, v)
    for n, c in (('rest xy', (P if ref is None else ref)[:, :2]), ('rest z', (P if ref is None else ref)[:, [2, 2]])): body.data.uv_layers.new(name=n).data.foreach_set('uv', c[q[seen]].astype(np.float32).ravel())
    body.data.uv_layers['UVMap'].active_render = True
    _attr(body, 'at', common.up(P if ref is None else ref), 'FLOAT_VECTOR'); body.data.materials.append(_skin(L, _find(*L['skin']), max(SUIT_LOW, suit_top or 1.605), (*tuple(suit_colour)[:3], 1), suit_waist))
    shoes = _mesh('Model shoes', BX, bf, np.concatenate([bvt[t] for t in bft])); play(shoes, BX, BW, 'shoes', -sole); _sub(shoes, 1, 2); _attr(shoes, 'at', common.up(BX), 'FLOAT_VECTOR'); shoes.data.materials.append(_leather())
    # the head's own things
    h = names.index('head'); e = bpy.data.objects.new('Model head', None); bpy.context.scene.collection.objects.link(e); e.empty_display_size = .05; e.hide_render = True; e.rotation_mode = 'QUATERNION'
    from mathutils import Matrix
    G = common.Z_UP @ M[:, h].astype(np.float64) @ np.linalg.inv(common.Z_UP); keys = np.zeros((len(G), 7)); was = None
    for i, m in enumerate(G):
        r = Matrix(m[:3, :3].tolist()).to_quaternion()
        if was is not None and r.dot(was) < 0: r.negate()
        was = r; keys[i] = [*m[:3, 3], *r]
    for c in range(7):
        path, i = ('location', c) if c < 3 else ('rotation_quaternion', c - 3); e.animation_data_create()
        if c == 0: e.animation_data.action = bpy.data.actions.new('Model head')
        fc = e.animation_data.action.fcurve_ensure_for_datablock(e, path, index=i); fc.keyframe_points.add(len(G))
        co = np.stack([np.arange(len(G)) + frame_start, keys[:, c]], 1); fc.keyframe_points.foreach_set('co', co.ravel()); fc.keyframe_points.foreach_set('interpolation', np.ones(len(G), np.int32)); fc.update()
    def fixed(ob): _follow(ob, e); objects.append(ob); return ob
    def fitted(name, path, mat, sub):
        X, _, f, ft, vt = _proxy(path, base)
        if name == 'Model eyes':  # without the clear caps over the irises: a coat on the ball does their work, and no light is lost in them
            keep = [i for i, c in enumerate(ft) if not (vt[c][:, 0].min() > .9 and vt[c][:, 1].max() < .15)]; f, ft = [f[i] for i in keep], [ft[i] for i in keep]
        ob = _mesh(name, X, f, np.concatenate([vt[t] for t in ft])); ob.data.materials.append(mat); keys = {}
        if name == 'Model eyes':
            for axis, k in ((1, 'yaw'), (0, 'pitch')):
                Y = X.copy(); c_, s_ = math.cos(.2), math.sin(.2); T = np.array([[c_, 0, s_], [0, 1, 0], [-s_, 0, c_]]) if axis == 1 else np.array([[1, 0, 0], [0, c_, s_], [0, -s_, c_]])
                for side in (X[:, 0] > 0, X[:, 0] <= 0): m = (X[side].min(0) + X[side].max(0)) / 2; Y[side] = (X[side] - m) @ T.T + m
                keys[k] = (Y, (eye_yaw if axis == 1 else eye_pitch) / .2)
        else:
            for k, share in face.items():
                Y = _proxy(path, dict(base, P=base['P'] + base['units'][k]))[0]
                if np.abs(Y - X).max() > 1e-5: keys[k] = (Y, share)
        _keys(ob, keys, frame_start); fixed(ob); _sub(ob, 0, sub) if sub else None; return ob
    fitted('Model eyes', _find('system', 'high-poly.mhclo'), _eyes(_find('system', f"{L['eye']}_eye.png"), L), 1)
    fitted('Model lashes', _find('system', 'eyelashes01.mhclo'), _alpha('Model lashes', _find('system', 'eyelashes01.png'), (.004, .003, .003, 1)), 0)
    fitted('Model brows', _find('system', 'eyebrow001.mhclo'), _alpha('Model brows', _find('system', 'eyebrow001.png'), tuple(np.array(L['hair']) * [1.4, 1.4, 1.4, 1])), 0)
    for ob in _hair(L['style'], P, base, _strands('Model hair', L['hair']), rng, ref): fixed(ob)
    return dict(objects=objects, body=body, sole=sole)


if __name__ == '__main__':  # blender -b -P show/blender/model.py -- <pack folder> [look]: builds her on one second of a walk
    import glob, tempfile, time
    a = sys.argv[sys.argv.index('--') + 1:]; _, w = common.load(sorted(glob.glob(os.path.join(a[0], 'walk-*.json')))[0]); t = time.time()
    r = build(a[0], w['bones'][::4][:24], look=(a + ['a'])[1], cache_dir=tempfile.mkdtemp()); print('model', [o.name for o in r['objects']], 'sole', round(r['sole'], 4), f'{time.time() - t:.1f} s')
