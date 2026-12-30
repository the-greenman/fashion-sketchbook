"""The place: a book stood open at the end of a dark, polished runway. The model steps out of its gutter.

Two pages of paper, six metres tall, glow from the foot up, as the fire climbs from the hem; loose leaves hang
along the hall. Everything is made here, nothing is loaded.

    v = venue.build('night', length=14)              # {'cameras': {...}, 'objects': [...], 'lights': {...}}
    venue.track(v['cameras'], roots, frame_start=1)  # roots (F, 3), metres, Blender's world, one per film frame
    venue.render_settings(scene, 'film'); venue.grade(scene)

The top of the runway is z = 0; the hall's floor is below it.
"""
import math, os, sys
import numpy as np
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

HALL = -0.45      # the hall's floor
HALF = 1.45       # half the runway's width
BOOK = 2.3        # where the book stands
STYLES = {
    # low: colour at the foot of the pages; high: further up; page: how bright they are; key, rim: watts for one lamp; haze: how strong the beams are
    'night': dict(low=(1.0, .21, .03), high=(1.0, .89, .76), page=.16, key=70, rim=150, haze=.045, air=.0, veil=.006, runway=(.012, .012, .014), rough=.12, wall=.05),
    'paper': dict(low=(1.0, .74, .50), high=(.92, .95, 1.0), page=.40, key=60, rim=80, haze=.02, air=.0, veil=.01, runway=(.55, .53, .50), rough=.25, wall=.25),
}


# ---- small helpers

def _coll(name='Venue'):
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c); return c


def _mat(name):
    m = bpy.data.materials.new(name)
    if m.node_tree is None: m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial')
    return m, nt, out


def _node(nt, kind, /, _in=None, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items(): setattr(n, k, v)
    for k, v in (_in or {}).items():
        if isinstance(v, bpy.types.NodeSocket): nt.links.new(v, n.inputs[k])
        else: n.inputs[k].default_value = v
    return n


def _math(nt, op, a, b=0.0, c=None):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, bpy.types.NodeSocket): nt.links.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    return n.outputs[0]


def _ramp(nt, fac, stops):
    n = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(fac, n.inputs[0]); e = n.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for s, (p, c) in zip(e, stops): s.position = p; s.color = (*c, 1) if len(c) == 3 else c
    return n.outputs[0]


def _plain(name, colour, rough=.6, spec=.3, emit=0.0, metal=0.0):
    m, nt, out = _mat(name)
    p = _node(nt, 'ShaderNodeBsdfPrincipled', {'Base Color': (*colour, 1), 'Roughness': rough, 'Specular IOR Level': spec, 'Metallic': metal})
    if emit: p.inputs['Emission Color'].default_value = (*colour, 1); p.inputs['Emission Strength'].default_value = emit
    nt.links.new(p.outputs[0], out.inputs[0]); return m


def _mesh(name, v, f, mat, coll, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f]); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if mat: me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); coll.objects.link(ob); return ob


def _box(name, lo, hi, mat, coll):
    (a, b, c), (d, e, f) = lo, hi
    v = [(a, b, c), (d, b, c), (d, e, c), (a, e, c), (a, b, f), (d, b, f), (d, e, f), (a, e, f)]
    return _mesh(name, v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, coll)


def _grid(name, P, mat, coll):
    """A sheet from points (rows, columns, 3), with uv: u along the columns, v up the rows."""
    R, C, _ = P.shape; i = np.arange(R * C).reshape(R, C)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    ob = _mesh(name, P.reshape(-1, 3), f, mat, coll, True)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, C), np.linspace(0, 1, R)), -1).reshape(-1, 2)
    ob.data.uv_layers.new(name='uv').data.foreach_set('uv', uv[f.ravel()].astype(np.float32).ravel()); return ob


def _aim(loc, to, roll=0.0):
    return (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, 'Z')


def _area(name, loc, to, size, watts, colour, coll, spread=math.pi, seen_in_floor=True):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = watts; l.color = colour; l.spread = spread
    ob = bpy.data.objects.new(name, l); coll.objects.link(ob); ob.matrix_world = Matrix.Translation(loc) @ _aim(loc, to)
    ob.visible_camera = False; ob.visible_glossy = seen_in_floor; return ob


# ---- the set

def _paper(name, s, strength, dots=True, grid=(34, 44), fade=0, lift=0.0):
    """A page lit from its foot: ember at the hem, then warm, then paper, then the dark of the hall. A dot grid as in a sketchbook."""
    m, nt, out = _mat(name)
    uv = _node(nt, 'ShaderNodeTexCoord').outputs['UV']; sep = _node(nt, 'ShaderNodeSeparateXYZ', {0: uv}); u, v = sep.outputs[0], sep.outputs[1]
    pos = _node(nt, 'ShaderNodeNewGeometry').outputs['Position']
    # the light climbs unevenly, in soft tongues
    n = _node(nt, 'ShaderNodeTexNoise', {'Vector': _node(nt, 'ShaderNodeMapping', {'Vector': pos, 'Scale': (.75, .75, .16)}).outputs[0], 'Scale': 1.0, 'Detail': 2.0})
    h = _math(nt, 'ADD', v, _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', n.outputs[0], .5), .55 if dots else .32)); h = _math(nt, 'ADD', h, lift)
    lo, hi = s['low'], s['high']; mid = tuple(.5 * a + .5 * b for a, b in zip(lo, hi))
    way = [np.array(c) for c in (lo, (1.0, .40, .09), (1.0, .72, .38), hi)]  # ember, amber, cream, paper: the order a flame has, never pink
    mix = lambda t, k: tuple(float(k * np.interp(t, (0, .33, .67, 1), [c[i] for c in way])) for i in range(3))
    col = _ramp(nt, h, [(0, mix(0, 1.6)), (.045, mix(.33, 1.1)), (.09, mix(.67, .85)), (.17, mix(1, .60)), (.62, mix(1, .24)), (.85, mix(1, .07)), (1, mix(1, .02))])
    # dark where a page goes in under the next one, bright at its free edge
    edge = _ramp(nt, u, [(0, (.10,) * 3), (.45, (.42,) * 3), (.95, (1.0,) * 3), (1, (2.2,) * 3)]) if dots else None
    if dots: col = _node(nt, 'ShaderNodeVectorMath', {0: col, 1: edge}, operation='MULTIPLY').outputs[0]
    if dots:
        st = _node(nt, 'ShaderNodeVectorMath', {0: uv, 1: (*grid, 1)}, operation='MULTIPLY').outputs[0]
        fr = _node(nt, 'ShaderNodeVectorMath', {0: st}, operation='FRACTION').outputs[0]
        d = _node(nt, 'ShaderNodeVectorMath', {0: fr, 1: (.5, .5, 0)}, operation='DISTANCE').outputs['Value']
        k = _node(nt, 'ShaderNodeMapRange', {'Value': d, 'From Min': .045, 'From Max': .07, 'To Min': .72, 'To Max': 1.0}).outputs[0]
        col = _node(nt, 'ShaderNodeVectorMath', {0: col, 'Scale': k}, operation='SCALE').outputs[0]
    if fade: col = _node(nt, 'ShaderNodeVectorMath', {0: col, 1: _ramp(nt, v, [(fade - .22, (1,) * 3), (fade, (0,) * 3)])}, operation='MULTIPLY').outputs[0]
    e = _node(nt, 'ShaderNodeEmission', {'Color': col, 'Strength': strength})
    b = _node(nt, 'ShaderNodeBsdfDiffuse', {'Color': (.30, .28, .26, 1)})
    nt.links.new(_node(nt, 'ShaderNodeAddShader', {0: e.outputs[0], 1: b.outputs[0]}).outputs[0], out.inputs[0])
    m.cycles.emission_sampling = 'NONE'; return m


def _book(s, coll):
    """Leaves fan out of the gutter to both sides, each shorter than the one behind it and curling to the front."""
    H = 6.4; made = []; t = np.linspace(0, 1, 60); z = np.linspace(0, 1, 40)
    for k, (reach, fwd, curl, top) in enumerate(((5.9, .35, .55, 0), (4.75, .55, .75, .10), (3.7, .75, .80, .04), (2.75, .85, .70, .16), (1.95, .80, .50, .08))):
        page = _paper(f'Page {k}', s, s['page'] * (1.0 - .05 * k), grid=(max(4, round(reach * 6)), 40))
        for side in (-1, 1):
            f = fwd * (1 if side < 0 else .92); x = .80 + (reach - .80) * t - .22 * curl * np.clip((t - .75) / .25, 0, 1) ** 2
            y = BOOK + .75 * np.exp(-t / .12) - f * np.sin(np.minimum(t * 1.15, 1) * math.pi / 2) ** 1.5 - curl * np.clip((t - .6) / .4, 0, 1) ** 2.2
            P = np.zeros((len(z), len(t), 3)); P[..., 0] = x; P[..., 1] = y; P[..., 2] = HALL + z[:, None] * (H - top)
            c = np.clip((t[None] - .55) / .45, 0, 1) * np.clip((z[:, None] - .6) / .4, 0, 1)  # the outer top corner droops forward
            P[..., 1] -= .7 * curl * c ** 2; P[..., 0] -= .5 * curl * c ** 2; P[..., 2] -= .45 * curl * c ** 2; P[..., 0] *= side
            made.append(_grid(f'Page {side} {k}', P, page, coll))
    # what is seen through the gutter: one more page, further back, brighter
    m = _paper('Beyond', {**s, 'high': tuple(.6 + .4 * c for c in s['high'])}, s['page'] * 1.45, dots=False, fade=.66, lift=.07)
    x = np.linspace(-2.2, 2.2, 20); P = np.zeros((len(z), 20, 3)); P[..., 0] = x; P[..., 1] = BOOK + 3.2; P[..., 2] = HALL + z[:, None] * 9
    made.append(_grid('Beyond', P, m, coll)); return made


def _leaves(s, coll, y0, y1):
    """Loose leaves hung along both walls: something lighter for the side cameras to see her against."""
    rng = np.random.default_rng(5); m = _paper('Leaf', s, s['page'] * .55, dots=False); made = []
    for side in (-1, 1):
        for i, y in enumerate(np.arange(y0, y1, -1.75)):
            w, h = 1.45, 5.2 + rng.uniform(-.5, .5); u, v = np.meshgrid(np.linspace(-.5, .5, 14), np.linspace(0, 1, 24)); a = rng.uniform(-.28, .28)
            bow = .16 * np.cos(u * math.pi) * rng.choice([-1, 1]) + .10 * np.sin(v * 5 + rng.uniform(0, 6))
            P = np.stack([side * (7.2 + rng.uniform(-.25, .25)) + math.sin(a) * u * w + bow, y + math.cos(a) * u * w, HALL + .05 + rng.uniform(0, .25) + v * h], -1)
            made.append(_grid(f'Leaf {side} {i}', P, m, coll))
    return made


def _runway(s, coll, y0, y1):
    m, nt, out = _mat('Runway')
    pos = _node(nt, 'ShaderNodeNewGeometry').outputs['Position']
    n = _node(nt, 'ShaderNodeTexNoise', {'Vector': pos, 'Scale': 1.7, 'Detail': 5.0, 'Roughness': .6}).outputs[0]
    r = _node(nt, 'ShaderNodeMapRange', {'Value': n, 'From Min': .3, 'From Max': .7, 'To Min': s['rough'] * .75, 'To Max': s['rough'] * 1.35}).outputs[0]
    p = _node(nt, 'ShaderNodeBsdfPrincipled', {'Base Color': (*s['runway'], 1), 'Roughness': r, 'Specular IOR Level': .6})
    nt.links.new(p.outputs[0], out.inputs[0])
    made = [_box('Runway', (-HALF, y1, HALL), (HALF, y0, 0), m, coll)]
    glow = _plain('Ember line', (1.0, .36, .10), emit=2.2)
    for side in (-1, 1):  # a warm line under the lip
        x = side * (HALF + .012); made.append(_box('Line', (min(x, x - side * .01), y1, -.075), (max(x, x + side * .01), y0, -.05), glow, coll))
    made.append(_box('Line', (-HALF, y1 - .022, -.075), (HALF, y1 - .012, -.05), glow, coll)); return made


# ---- the people

def _person(k, rng, mats, coll):
    """Someone seated, facing -x... turned by whoever places them. Balls along the limbs, melted together: soft clothes, no faces."""
    parts = {i: [] for i in range(5)}  # 0 coat, 1 trousers, 2 skin, 3 hair, 4 shoes

    def limb(m, a, b, ra, rb, squash=(1, 1, 1)):
        a, b = np.array(a, float), np.array(b, float); n = max(2, int(np.linalg.norm(b - a) / (.3 * min(ra, rb))) + 1)
        for t in np.linspace(0, 1, n): parts[m].append((a + (b - a) * t, ra + (rb - ra) * t, squash))
    lean = rng.uniform(-.05, .24); tw = rng.uniform(-.06, .06); hip = .52; neck = np.array([lean + .02, tw, hip + .50]); w = rng.uniform(.155, .19)
    limb(0, (0, 0, hip - .02), (lean * .5, tw * .5, hip + .25), .135, .13, (.85, 1.2, 1)); limb(0, (lean * .5, tw * .5, hip + .25), (lean, tw, hip + .40), .13, .115, (.8, 1.35, 1))
    for sd in (-1, 1): limb(0, (lean, tw + sd * .05, hip + .455), (lean, tw + sd * w, hip + .405), .07, .06)
    cross = k % 2 == 0
    for sd in (-1, 1):
        knee = np.array([.46, sd * rng.uniform(.07, .13), hip + .0]); foot = np.array([.44 + rng.uniform(-.08, .1), knee[1], .09])
        if cross and sd == 1: knee = np.array([.45, -.02, hip + .11]); foot = np.array([.62, -.13, .24])
        limb(1, (0, sd * .09, hip - .02), knee, .092, .068); limb(1, knee, foot, .06, .038 if k % 3 == 1 else .052)
        limb(4, foot + (0, 0, -.03), foot + (.15, 0, -.06), .042, .032)
        el = np.array([.13 + lean * .6, tw + sd * (w + .085), hip + .17]); hand = np.array([.33, sd * rng.uniform(.02, .10), hip + .13])
        if k % 4 == 3 and sd == 1: el = np.array([.24, w + .04, hip + .20]); hand = np.array([.36, .08, hip + .47])  # holds a phone up
        limb(0, (lean, tw + sd * w, hip + .41), el, .06, .05); limb(0, el, hand, .05, .036); limb(2, hand, hand + (.06, 0, 0), .036, .03)
    limb(0, neck + (0, 0, -.05), neck + (.005, 0, .025), .10, .066); limb(2, neck, neck + (.02, 0, .10), .058, .055)
    nod = rng.uniform(-.02, .02); head = neck + (.055, 0, .165)
    limb(2, head + (.0, 0, .035), head + (.014, 0, -.02), .078, .070, (1.05, .84, 1.1)); limb(2, head + (.03, 0, -.045), head + (.045, 0, -.062), .050, .036, (1, .95, 1)); limb(2, head + (.068, 0, .012), head + (.082, 0, -.016), .018, .021)
    style = k % 4; limb(3, head + (-.022, 0, .055), head + (-.04, 0, .015), .086, .084, (1, .92, 1))
    if style == 0: limb(3, head + (-.10, 0, .05), head + (-.115, 0, .04), .042, .042)  # a knot
    elif style == 1: limb(3, head + (-.05, 0, -.01), head + (-.075, 0, -.20), .078, .058, (.75, 1.25, 1))  # long
    elif style == 2: limb(3, head + (-.035, 0, .0), head + (-.04, 0, -.075), .088, .080, (.8, 1.1, 1))  # a bob
    if k % 9 == 5: limb(3, head + (-.01, 0, .085), head + (-.01, 0, .09), .15, .15, (1, 1, .10)); limb(3, head + (-.01, 0, .10), head + (-.01, 0, .14), .085, .08)  # a hat
    if k % 5 == 2: limb(0, neck + (.03, 0, -.02), neck + (.05, 0, .03), .09, .08)  # a scarf
    v, f, mi = [], [], []; base = bpy.data.meshes.new('ball')
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1); bm.to_mesh(base); bm.free()
    bv = np.array([x.co for x in base.vertices]); bf = np.array([x.vertices for x in base.polygons]); at = 0
    for m, balls in parts.items():
        if not balls: continue
        vv = np.concatenate([bv * r * np.array(sq) + c for c, r, sq in balls]); ff = np.concatenate([bf + i * len(bv) for i in range(len(balls))])
        ob = _mesh('part', vv, ff, None, coll); mod = ob.modifiers.new('r', 'REMESH'); mod.mode = 'VOXEL'; mod.voxel_size = .016 if m in (0, 1) else .012
        sm = ob.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = 6
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        n = len(me.vertices); a = np.empty(n * 3); me.vertices.foreach_get('co', a); v.append(a.reshape(-1, 3))
        q = np.array([p.vertices[:] for p in me.polygons if len(p.vertices) == 4]); f.append(q + at); mi += [m] * len(q); at += n
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    bpy.data.meshes.remove(base)
    ob = _mesh(f'Guest {k}', np.concatenate(v), np.concatenate(f), None, coll, True)
    for m in mats: ob.data.materials.append(m)
    ob.data.polygons.foreach_set('material_index', np.array(mi, np.int32)); me = ob.data; bpy.data.objects.remove(ob); return me


def _cloth_of(name, shades):
    m, nt, out = _mat(name); r = _node(nt, 'ShaderNodeObjectInfo').outputs['Random']
    if name == 'Guest trousers' or name == 'Guest hair': r = _math(nt, 'FRACT', _math(nt, 'MULTIPLY', r, 7.13))
    c = _ramp(nt, r, [(i / len(shades), s) for i, s in enumerate(shades)]); c.node.color_ramp.interpolation = 'CONSTANT'
    p = _node(nt, 'ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .8, 'Specular IOR Level': .2}); nt.links.new(p.outputs[0], out.inputs[0]); return m


def _audience(coll, y0, y1, rng):
    mats = [_cloth_of('Guest coat', [(.012, .012, .014), (.03, .03, .035), (.05, .042, .035), (.02, .025, .04), (.09, .085, .078), (.015, .015, .015), (.06, .02, .018), (.05, .05, .052)]),
            _cloth_of('Guest trousers', [(.012, .012, .014), (.03, .035, .05), (.05, .045, .04), (.015, .015, .015)]),
            _cloth_of('Guest skin', [(.30, .18, .12), (.10, .055, .035), (.36, .23, .16), (.20, .11, .07), (.05, .028, .02)]),
            _cloth_of('Guest hair', [(.012, .009, .007), (.05, .028, .015), (.02, .013, .01), (.16, .10, .05), (.25, .24, .23)]),
            _plain('Guest shoes', (.012, .012, .012), .35)]
    kinds = [_person(k, rng, mats, coll) for k in range(18)]; made = []
    bench = _plain('Bench', (.05, .047, .043), .5); phone = _plain('Phone', (.012, .012, .014), .3); screen = _plain('Phone light', (.75, .85, 1.0), emit=.45)
    pm = bpy.data.meshes.new('Phone'); a, b, c = .004, .037, .076
    pm.from_pydata([(x, y, z) for x in (-a, a) for y in (-b, b) for z in (-c, c)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    pm.materials.append(phone); pm.materials.append(screen); pm.polygons[0].material_index = 1
    for side in (-1, 1):
        for row, (x, lift) in enumerate(((HALF + 1.0, 0.0), (HALF + 1.95, .16))):
            z = HALL + lift; made.append(_box('Bench', (side * x - .2, y1, z + .36), (side * x + .2, y0, z + .42), bench, coll))
            if lift: made.append(_box('Riser', (min(side * (x - .42), side * (x + .9)), y1 - .3, HALL), (max(side * (x - .42), side * (x + .9)), y0 + .3, z), bench, coll))
            for i, y in enumerate(np.arange(y0 - .4, y1 + .3, -.60)):
                if rng.random() < .04: continue
                k = int(rng.integers(18)); ob = bpy.data.objects.new('Guest', kinds[k]); coll.objects.link(ob)
                turn = (math.pi if side > 0 else 0) + rng.normal(0, .20); sc = rng.uniform(.93, 1.05)
                ob.matrix_world = Matrix.Translation((side * (x + rng.uniform(-.04, .06)), y + rng.uniform(-.06, .06), z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Diagonal((sc, sc * rng.uniform(.95, 1.12), sc, 1))
                made.append(ob)
                if k % 4 == 3 and rng.random() < .7:
                    ph = bpy.data.objects.new('Phone', pm); coll.objects.link(ph); ph.matrix_world = ob.matrix_world @ Matrix.Translation((.44, .08, 1.02)) @ Matrix.Rotation(-.1, 4, 'Y'); made.append(ph)
    return made


# ---- light

def _beam(name, loc, to, r0, r1, strength, colour, coll):
    """A cone of lit air that only adds light: no volume is traced."""
    m = bpy.data.materials.get('Beam')
    if not m:
        m, nt, out = _mat('Beam'); m.cycles.emission_sampling = 'NONE'
        uv = _node(nt, 'ShaderNodeSeparateXYZ', {0: _node(nt, 'ShaderNodeTexCoord').outputs['UV']}); g = _node(nt, 'ShaderNodeNewGeometry')
        f = _math(nt, 'ABSOLUTE', _node(nt, 'ShaderNodeVectorMath', {0: g.outputs['Normal'], 1: g.outputs['Incoming']}, operation='DOT_PRODUCT').outputs['Value'])
        fall = _math(nt, 'POWER', _math(nt, 'SUBTRACT', 1.0, uv.outputs[1]), 1.6); k = _math(nt, 'MULTIPLY', _math(nt, 'POWER', f, 2.2), fall)
        e = _node(nt, 'ShaderNodeEmission', {'Color': (*colour, 1), 'Strength': _math(nt, 'MULTIPLY', k, strength)})
        seen = _node(nt, 'ShaderNodeLightPath').outputs['Is Camera Ray']
        nt.links.new(_node(nt, 'ShaderNodeAddShader', {0: _node(nt, 'ShaderNodeBsdfTransparent').outputs[0], 1: _node(nt, 'ShaderNodeMixShader', {0: seen, 2: e.outputs[0]}).outputs[0]}).outputs[0], out.inputs[0])
    a = np.linspace(0, 2 * math.pi, 33); L = (Vector(to) - Vector(loc)).length; P = np.zeros((2, 33, 3))
    for i, (r, d) in enumerate(((r0, 0), (r1, L))): P[i] = np.stack([r * np.cos(a), r * np.sin(a), np.full(33, -d)], -1)
    ob = _grid(name, P, m, coll); ob.matrix_world = Matrix.Translation(loc) @ _aim(loc, to)
    for w in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission', 'visible_volume_scatter'): setattr(ob, w, False)
    return ob


def _only(light, name, obs, state):
    """A lamp that leaves these things out (EXCLUDE), or lights nothing else (INCLUDE)."""
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if not c.objects:
        for o in obs: c.objects.link(o)
        for e in c.collection_objects: e.light_linking.link_state = state
    light.light_linking.receiver_collection = c


def _lights(s, coll, y0, y1):
    L = {}; made = []; key = (1.0, .955, .90); rim = (.84, .92, 1.0); black = _plain('Truss', (.02, .02, .022), .4)
    for i, y in enumerate((-3.2, -5.8, -8.4, -11.0)):  # soft, high, some forty degrees off the line of the walk: folds need a side that is darker
        L[f'key{i}'] = _area(f'Key {i}', (3.1, y, 4.9), (0, y + 3.3, 1.1), (1.8, 1.1), s['key'], key, coll, math.radians(95), False)
    for side in (-1, 1):
        L[f'rim{side}0'] = _area(f'Rim {side} 0', (side * .74, 2.75, 3.7), (side * .1, -.3, 1.0), (.3, 1.2), s['rim'] * .55, rim, coll, math.radians(80))  # in the gutter, for her first steps
        for i, y in enumerate((.3, -2.6), 1):  # from behind, both sides: the edge that lifts black off black
            a = (side * 3.5, y, 3.9); b = (0, y - 2.8, 1.0)
            L[f'rim{side}{i}'] = _area(f'Rim {side} {i}', a, b, (.22, 1.5), s['rim'], rim, coll, math.radians(80)); made.append(_beam('Beam', a, b, .10, .75, s['haze'], (1, .93, .85), coll))
            made.append(_box('Lamp', (a[0] - .2, a[1] - .02, a[2] + .02), (a[0] + .2, a[1] + .30, a[2] + .4), black, coll))
    L['glow'] = _area('Glow', (0, BOOK + 1.6, 1.4), (0, -4, .7), (1.5, 2.6), 60, (1.0, .62, .34), coll, seen_in_floor=False)  # from the gutter
    L['fill'] = _area('Fill', (0, -9, 6.6), (0, -5, 0), (9, 14), 12, (.80, .88, 1.0), coll, seen_in_floor=False)
    L['face'] = _area('Face', (0, -12.6, 2.3), (0, -5, 1.1), (2.6, 1.2), 19, key, coll, math.radians(70), False)  # low, from the press end: under the brow, and the front of the cloth
    for side in (-1, 1): L[f'house{side}'] = _area(f'House {side}', (side * 6.4, -4, 4.6), (side * 2.4, -5, 0), (.6, 12), 95, (1.0, .74, .54), coll, seen_in_floor=False)  # the guests' own: an edge from behind
    for side in (-1, 1): made += [_box('Truss', (side * 3.5 - .03, y1, z), (side * 3.5 + .03, y0, z + .06), black, coll) for z in (4.35, 4.65)]
    return L, made


def _veil(s, coll, y0, y1):
    """Air between her and the guests: a sheet along each edge of the runway that adds a little light, seen only from the inside."""
    m, nt, out = _mat('Veil'); m.cycles.emission_sampling = 'NONE'; g = _node(nt, 'ShaderNodeNewGeometry'); uv = _node(nt, 'ShaderNodeSeparateXYZ', {0: _node(nt, 'ShaderNodeTexCoord').outputs['UV']})
    n = _node(nt, 'ShaderNodeTexNoise', {'Vector': g.outputs['Position'], 'Scale': .5, 'Detail': 2.0}).outputs[0]
    k = _math(nt, 'MULTIPLY', _math(nt, 'MULTIPLY', n, 2.0), _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', 1.0, g.outputs['Backfacing']), _math(nt, 'POWER', _math(nt, 'SUBTRACT', 1.0, uv.outputs[1]), 1.3)))
    k = _math(nt, 'MULTIPLY', k, _node(nt, 'ShaderNodeLightPath').outputs['Is Camera Ray'])
    e = _node(nt, 'ShaderNodeEmission', {'Color': (1.0, .74, .52, 1), 'Strength': _math(nt, 'MULTIPLY', k, s['veil'])})
    nt.links.new(_node(nt, 'ShaderNodeAddShader', {0: _node(nt, 'ShaderNodeBsdfTransparent').outputs[0], 1: e.outputs[0]}).outputs[0], out.inputs[0]); made = []
    for side in (-1, 1):
        y = np.linspace(y0, y1, 8)[::side]; P = np.zeros((2, 8, 3)); P[..., 0] = side * (HALF + .04); P[..., 1] = y; P[1, :, 2] = 4.5; P[0, :, 2] = HALL + .01
        ob = _grid('Veil', P, m, coll); made.append(ob)
        for w in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission', 'visible_volume_scatter'): setattr(ob, w, False)
    return made


# ---- cameras

FIGURE = 2.02     # croquis and shoes
CAMERAS = {'front': dict(lens=150, f=2.0), 'side': dict(lens=38, f=1.2), 'low': dict(lens=40, f=1.6), 'detail': dict(lens=70, f=2.8), 'cuff': dict(lens=100, f=4.0), 'face': dict(lens=100, f=3.2), 'back': dict(lens=46, f=1.8), 'pose': dict(lens=85, f=2.8), 'wide': dict(lens=33, f=1.4)}


def _cameras(coll):
    cams = {}
    for n, c in CAMERAS.items():
        d = bpy.data.cameras.new(n); d.sensor_width = 36; d.lens = c['lens']; d.clip_start = .05; d.clip_end = 80; d.dof.use_dof = True;
        if n == 'pose': d.sensor_fit = 'VERTICAL'; d.sensor_height = 36  # the same height of picture upright or lying down
        d.dof.aperture_fstop = c['f']; d.dof.aperture_blades = 9
        ob = bpy.data.objects.new('Camera ' + n, d); coll.objects.link(ob); cams[n] = ob
    track(cams, np.array([[0, -5.5, 0]]), 1, animate=False); return cams


def _smooth(x, s):
    if len(x) < 3: return x
    r = min(int(3 * s), len(x) * 2); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); p = np.pad(x, ((r, r), (0, 0)), 'edge')
    return np.stack([np.convolve(p[:, i], k, 'valid') for i in range(x.shape[1])], -1)


def _plan(name, p, pose, mark=None):
    """Where a camera stands, what it looks at, its lens, for the figure's place p (F, 3) and where she poses. `mark` (F, 3): the very thing to look at."""
    F = len(p); o = np.ones(F); at = lambda dx, dy, h: p + np.array([dx, dy, h], float); fixed = lambda *q: np.tile(np.array(q, float), (F, 1)); far = lambda a, b: np.linalg.norm(a - b, axis=1)
    if name == 'front': loc = fixed(0, pose[1] - 16.7, 1.05); to = at(0, 0, 1.0); lens = np.clip(20.25 * far(loc, to) / 2.48, 120, 200)
    elif name == 'side': loc = np.stack([4.9 * o, p[:, 1] - .7, 1.85 * o], -1); to = at(0, -.1, .97); lens = o * 38
    elif name == 'low': loc = fixed(-1.25, pose[1] - 3.3, .22); to = at(0, 0, 1.03); lens = np.clip(20.25 * far(loc, to) / 2.45, 24, 75)
    elif name == 'detail': loc = at(-.95, -3.4, .95); to = at(0, 0, .84); lens = o * 70
    elif name == 'cuff': to = at(-.27, -.05, .98) if mark is None else mark; loc = to + np.array([-.75, -2.6, .12]); lens = o * 100
    elif name == 'face': to = at(0, 0, 1.70) if mark is None else mark - np.array([0, 0, .10]); loc = to + np.array([-.75, -3.1, .02]); lens = o * 100
    elif name == 'back': loc = at(-.9, -5.4, 1.15); to = at(0, 0, 1.0); lens = o * 46
    elif name == 'pose': loc = fixed(pose[0] - 1.75, pose[1] - 5.2, 1.18); to = at(0, 0, 1.0); lens = o * 85
    else: loc = fixed(0, pose[1] - 9.2, 2.7); to = fixed(0, pose[1] + 3, 1.75); lens = o * 33
    return loc, to, lens


def marks(names, bones, lift=0.0):
    """What the 'cuff' and 'face' cameras can follow, from the bones as exported, one per film frame: her right wrist and her head."""
    M = common.mats(bones); at = lambda n: M[:, list(names).index(n), :3, 3] + np.array([0, 0, lift]); return {'cuff': at('hand_r') + [0, 0, .02], 'face': at('head') + [0, 0, .06]}


def track(cameras, root_xyz_per_frame, frame_start=1, *, smooth=9.0, animate=True, marks=None, tall=2.07):
    """Keys every camera for a walk: place, aim, lens and focus. Roots are (F, 3), metres, Blender's world: where she stands, z how far off the floor.
    `marks`, if there are any: {'cuff': (F, 3), 'face': (F, 3)}, where the wrist and the middle of the head are, for those cameras to follow."""
    r = np.asarray(root_xyz_per_frame, float).reshape(-1, 3).copy(); r[:, 2] = np.where(r[:, 2] > .4, 0, r[:, 2]); aim = _smooth(r, smooth); near = _smooth(r, 2.0); pose = r[int(np.argmin(r[:, 1]))]
    for name, ob in cameras.items():
        if name not in CAMERAS: continue
        loc, to, lens = _plan(name, aim, pose, None if name not in (marks or {}) else _smooth(np.asarray(marks[name], float), 2.5)); ob.rotation_mode = 'XYZ'; last = None
        k = tall / 2.07  # the views were made for the sketchbook's figure, which is very tall
        if name != 'wide': to = to.copy(); lens = lens / k; to[:, 2] *= 1 if name in (marks or {}) else k; loc = loc.copy(); loc[:, 2] = loc[:, 2] + (0 if name in (marks or {}) else .5 * (k - 1))
        if animate and ob.animation_data: ob.animation_data_clear()
        if animate and ob.data.animation_data: ob.data.animation_data_clear()
        for i in range(len(r)):
            R = (Vector(to[i]) - Vector(loc[i])).to_track_quat('-Z', 'Y'); e = R.to_euler('XYZ', last) if last else R.to_euler('XYZ'); last = e
            ob.location = loc[i]; ob.rotation_euler = e; ob.data.lens = lens[i]
            body = Vector((near[i, 0], near[i, 1], to[i][2] if name != 'wide' else 1.0)) if name not in ('cuff', 'face') else Vector(to[i])
            ob.data.dof.focus_distance = max(.3, (body - Vector(loc[i])).dot(R @ Vector((0, 0, -1))) - .10)  # the front of her, not her spine
            if animate:
                f = frame_start + i; ob.keyframe_insert('location', frame=f); ob.keyframe_insert('rotation_euler', frame=f); ob.data.keyframe_insert('lens', frame=f); ob.data.dof.keyframe_insert('focus_distance', frame=f)
    return cameras


# ---- the picture

def render_settings(scene, quality='film'):
    """draft: a look, 960 x 540. film: 1920 x 1080. still: 2160 x 3840, upright."""
    r = scene.render; c = scene.cycles; r.engine = 'CYCLES'; q = dict(draft=(32, .06, 960, 540, False), film=(80, .025, 1920, 1080, True), still=(384, .008, 2160, 3840, False))[quality]
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
        c.device = 'GPU'
    except Exception as e: print('no OptiX:', e)
    c.samples, c.adaptive_threshold, r.resolution_x, r.resolution_y, r.use_motion_blur = q; r.resolution_percentage = 100; r.fps = 24; r.motion_blur_shutter = .5
    c.use_adaptive_sampling = True; c.adaptive_min_samples = 16; c.use_light_tree = True; c.use_guiding = False
    c.use_denoising = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
    # Intel's keeps cloth texture better; OptiX's is quicker
    c.denoiser = 'OPENIMAGEDENOISE' if quality == 'still' else 'OPTIX'; c.denoising_use_gpu = True
    c.max_bounces = 6; c.diffuse_bounces = 2 if quality != 'still' else 3; c.glossy_bounces = 3; c.transmission_bounces = 4; c.transparent_max_bounces = 16; c.volume_bounces = 0
    c.caustics_reflective = c.caustics_refractive = False; c.blur_glossy = 1.0; c.sample_clamp_direct = 0; c.sample_clamp_indirect = 4.0
    r.use_persistent_data = quality != 'still'; r.film_transparent = False; c.use_auto_tile = quality == 'still'; c.tile_size = 2048; c.seed = 0; c.use_animated_seed = True


def grade(scene, exposure=0.0, look='Medium High Contrast', glow=.17, view='Filmic'):
    """Filmic, because the dyes must stay what they are: measured on the red #8f1d1d it keeps the hue, where AgX turns it to orange (its green over its blue)
    and Khronos' neutral loses the black. A little bloom from the lens."""
    v = scene.view_settings; scene.display_settings.display_device = 'sRGB'; v.view_transform = view
    try: v.look = look
    except TypeError: v.look = 'None'
    v.exposure = exposure; v.gamma = 1.0
    try:
        old = bpy.data.node_groups.get('Grade')
        if old: bpy.data.node_groups.remove(old)
        g = bpy.data.node_groups.new('Grade', 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        a = g.nodes.new('CompositorNodeRLayers'); a.scene = scene; b = g.nodes.new('CompositorNodeGlare'); o = g.nodes.new('NodeGroupOutput')
        for k, x in {'Type': 'Bloom', 'Quality': 'Medium', 'Threshold': .9, 'Smoothness': .4, 'Strength': glow, 'Size': .55, 'Maximum': 6.0, 'Clamp': True}.items(): b.inputs[k].default_value = x
        g.links.new(a.outputs['Image'], b.inputs['Image']); g.links.new(b.outputs['Image'], o.inputs[0]); scene.compositing_node_group = g; scene.render.use_compositing = True; scene.render.compositor_device = 'GPU'
    except Exception as e: print('no bloom:', e)


def build(style='night', length=14):
    s = STYLES[style]; scene = bpy.context.scene; coll = _coll(); rng = np.random.default_rng(11); y0, y1 = 2.9, 2.9 - length
    w = bpy.data.worlds.new('Hall'); scene.world = w
    if w.node_tree is None: w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.55, .65, .85, 1); b.inputs[1].default_value = .006
    floor = _plain('Hall floor', (.02, .019, .018), .45); wall = _plain('Hall wall', (.018, .017, .017), .9)
    made = [_box('Hall floor', (-9, -24, HALL - .1), (9, 8, HALL), floor, coll), _box('Wall', (-9, 7, HALL), (9, 7.1, 9), wall, coll)]
    for side in (-1, 1): made.append(_box('Wall', (min(side * 8.6, side * 8.7), -24, HALL), (max(side * 8.6, side * 8.7), 8, 9), wall, coll))
    made += _runway(s, coll, y0, y1) + _book(s, coll) + _leaves(s, coll, .6, y1 - 3); guests = _audience(coll, 0.4, y1 + .2, rng); dim = [o for o in made if o.name.startswith(('Page', 'Beyond', 'Leaf', 'Wall', 'Hall'))]
    made += _veil(s, coll, .6, -23)
    if s['air']:
        m, nt, out = _mat('Air'); nt.links.new(_node(nt, 'ShaderNodeVolumeScatter', {'Density': s['air'], 'Anisotropy': .4}).outputs[0], out.inputs['Volume']); made.append(_box('Air', (-5, -12, HALL + .02), (5, 5, 7), m, coll))
    lights, more = _lights(s, coll, y0, y1); made += guests + more
    dim += [o for o in more if o.name.startswith(('Lamp', 'Truss'))]
    for n, l in lights.items():  # the lamps on her leave the guests and the paper in the dark
        if n[:3] == 'rim': _only(l, 'Not lit by the rims', guests + dim + [o for o in made if o.name.startswith('Runway')], 'EXCLUDE')
        elif n[:3] in ('key', 'glo', 'fil', 'fac'): _only(l, 'Not lit by the lamps', guests + dim, 'EXCLUDE')
        else: _only(l, 'Guests', guests, 'INCLUDE')
    cams = _cameras(coll); scene.camera = cams['front']; grade(scene)
    return dict(cameras=cams, objects=made, lights=lights, collection=coll, style=style)


# ---- a test: blender -b --python venue.py -- out_dir cameras frames [quality] [percent]

def _stand_in(data, cache):
    """The walk in clay, in the clothes as they were simulated. Frame 0 is the first."""
    import json, fabric
    o = json.load(open(data + '/show.json'))['outfits'][0]; z = np.load(f'{data}/{o["id"]}-cloth.npz'); _, fig = common.load(data + '/figure'); _, W = common.load(f'{data}/walk-{o["id"]}'); os.makedirs(cache, exist_ok=True)
    P = common.up(common.skinned(fig, z['bones'])); common.write_pc2(cache + '/body.pc2', P); ob = common.add_mesh('Body', P[0], fig['triangles']); common.play_cache(ob, cache + '/body.pc2', 0); ob.data.materials.append(_plain('Clay', (.06, .06, .065), .6))
    for k, g in enumerate(o['garments']):
        head, A = common.load(f'{data}/{g["file"]}'); P = common.up(z[f'g{k}']); ob = common.add_mesh(g['name'], P[0], A['triangles']); common.write_pc2(f'{cache}/g{k}.pc2', P)
        if os.environ.get('PLAIN'): ob.data.materials.append(_plain('Wool', (.0110, .0110, .0137), .8, .3))  # #1b1b1f
        else: fabric.dress(ob, head, A, data, cache)
        common.play_cache(ob, f'{cache}/g{k}.pc2', 0); m = ob.modifiers.new('s', 'SUBSURF'); m.render_levels = 1
        if not os.environ.get('PLAIN'): fabric.finish(ob)
    fabric.look_through(bpy.context.scene); return common.up(W['root'])[::4][:len(z['bones'])]


if __name__ == '__main__':
    import time
    a = sys.argv[sys.argv.index('--') + 1:]; out, names, frames = a[0], a[1].split(','), [int(x) for x in a[2].split(',')]; quality = a[3] if len(a) > 3 else 'draft'
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; t = time.time()
    if os.environ.get('AIR'): STYLES['night']['air'] = float(os.environ['AIR'])
    v = build(os.environ.get('STYLE', 'night')); print('BUILT', time.time() - t); roots = _stand_in(os.environ['SHOW_DATA'], out + '/cache'); track(v['cameras'], roots, 0); print('READY', roots.min(0), roots.max(0), int(roots[:, 1].argmin()), time.time() - t)
    render_settings(sc, quality)
    if len(a) > 4: sc.render.resolution_percentage = int(a[4])
    sc.render.image_settings.file_format = 'PNG'
    for n in names:
        if n == 'guests':
            c = bpy.data.objects.new('x', bpy.data.cameras.new('x')); sc.collection.objects.link(c); c.data.lens = 50; c.location = (-.3, -5.6, .9); c.rotation_euler = (Vector((2.6, -3.6, .2)) - c.location).to_track_quat('-Z', 'Y').to_euler(); v['cameras'][n] = c
            for l in v['lights'].values(): l.light_linking.receiver_collection = None
        sc.camera = v['cameras'][n]
        for f in frames: sc.frame_set(f); sc.render.filepath = f'{out}/{n}-{f:04d}.png'; t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', n, f, round(time.time() - t, 2))
