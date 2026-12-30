#!/usr/bin/env python3
"""Hangs an outfit on the walking figure: every garment of it together, on the graphics card.

    python show/simulate.py <folder written by run-export.mjs> <outfit id> [--substeps 40]

Each thread wants the length it had on the flat pattern, so darts, flare and ease shape the cloth as they do on a dressmaker's stand.
Method: extended position based dynamics with small steps. Threads and folds are solved colour by colour (no two in a colour share a point),
then contact with the living skin, with the garments underneath, and with the garment itself.
Writes <outfit>-cloth.npz: for each garment its points at 24 frames a second, in the sketchbook's world, and the bones that belong to them.
"""
import argparse, glob, json, os, sys, time
import numpy as np
import warp as wp
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender'))
from common import load

wp.config.quiet = True
FPS = 24


# ---- what is solved -------------------------------------------------------------------------------------------------
@wp.kernel
def skin_body(rest: wp.array(dtype=wp.vec3), idx: wp.array2d(dtype=wp.int32), wgt: wp.array2d(dtype=wp.float32), M: wp.array(dtype=wp.mat44), out: wp.array(dtype=wp.vec3), vel: wp.array(dtype=wp.vec3), first: int):
    i = wp.tid(); p = wp.vec3(0.0, 0.0, 0.0)
    for k in range(4):
        w = wgt[i, k]
        if w > 0.0: p = p + w * wp.transform_point(M[idx[i, k]], rest[i])
    vel[i] = wp.where(first == 1, wp.vec3(0.0, 0.0, 0.0), p - out[i]); out[i] = p

@wp.kernel
def begin(x: wp.array(dtype=wp.vec3), old: wp.array(dtype=wp.vec3), v: wp.array(dtype=wp.vec3), n: wp.array(dtype=wp.vec3), area_mass: wp.array(dtype=wp.float32), wind: wp.vec3, drag: float, calm: float, dt: float):
    i = wp.tid(); old[i] = x[i]; u = v[i] + wp.vec3(0.0, -9.81, 0.0) * dt
    rel = u - wind; nn = n[i]; k = drag / area_mass[i]                    # air is pushed out of the way: cloth moves edge on far more easily than flat on
    along = wp.dot(rel, nn); u = u - nn * along * (1.0 - wp.exp(-k * (0.4 + wp.abs(along)) * dt)); u = u * wp.exp(-calm * dt)
    s = wp.length(u)
    if s > 12.0: u = u * (12.0 / s)
    v[i] = u; x[i] = x[i] + u * dt

@wp.kernel
def threads(x: wp.array(dtype=wp.vec3), w: wp.array(dtype=wp.float32), e: wp.array(dtype=wp.vec2i), rest: wp.array(dtype=wp.float32), comp: wp.array(dtype=wp.float32), off: int, dt2: float):
    k = wp.tid() + off; a = e[k][0]; b = e[k][1]; d = x[a] - x[b]; l = wp.length(d)
    if l < 1.0e-7: return
    c = l - rest[k]; soft = comp[k]
    if c < 0.0: soft = soft * 6.0                                         # cloth buckles sooner than it is squeezed
    s = -c / (w[a] + w[b] + soft / dt2) / l; x[a] = x[a] + d * (s * w[a]); x[b] = x[b] - d * (s * w[b])

@wp.kernel
def folds(x: wp.array(dtype=wp.vec3), w: wp.array(dtype=wp.float32), h: wp.array(dtype=wp.vec4i), c: wp.array(dtype=wp.vec4), comp: wp.array(dtype=wp.float32), off: int, dt2: float):
    k = wp.tid() + off; q = h[k]; g = c[k]; L = x[q[0]] * g[0] + x[q[1]] * g[1] + x[q[2]] * g[2] + x[q[3]] * g[3]
    s = 0.0
    for j in range(4): s += w[q[j]] * g[j] * g[j]
    L = L / (s + comp[k] / dt2)
    for j in range(4): x[q[j]] = x[q[j]] - L * (w[q[j]] * g[j])

@wp.kernel
def held(x: wp.array(dtype=wp.vec3), pos: wp.array(dtype=wp.vec3), idx: wp.array2d(dtype=wp.int32), wgt: wp.array2d(dtype=wp.float32), hold: wp.array(dtype=wp.float32), M: wp.array(dtype=wp.mat44), slack: float):
    i = wp.tid(); h = hold[i]
    if h > 1.0: return
    p = wp.vec3(0.0, 0.0, 0.0)
    for k in range(4):
        if wgt[i, k] > 0.0: p = p + wgt[i, k] * wp.transform_point(M[idx[i, k]], pos[i])
    d = x[i] - p; l = wp.length(d); m = h * slack
    if l > m: x[i] = x[i] - d * ((l - m) / l * 0.5)

@wp.kernel
def on_skin(x: wp.array(dtype=wp.vec3), old: wp.array(dtype=wp.vec3), sleeved: wp.array(dtype=wp.int32), whole: wp.uint64, trunk: wp.uint64, vel: wp.array(dtype=wp.vec3), arms: int, gap: wp.array(dtype=wp.float32), rub: float):
    i = wp.tid(); m = whole
    if arms == 0 and sleeved[i] == 0: m = trunk
    q = wp.mesh_query_point_sign_normal(m, x[i], 0.06)
    if not q.result: return
    mesh = wp.mesh_get(m); p = wp.mesh_eval_position(m, q.face, q.u, q.v); d = x[i] - p; l = wp.length(d)
    n = wp.mesh_eval_face_normal(m, q.face)
    if l > 1.0e-6: n = d * (q.sign / l)
    far = l * q.sign
    if far >= gap[i]: return
    push = wp.min(gap[i] - far, 0.02); x[i] = x[i] + n * push
    a = mesh.indices[q.face * 3]; b = mesh.indices[q.face * 3 + 1]; c = mesh.indices[q.face * 3 + 2]
    dv = q.u * vel[a] + q.v * vel[b] + (1.0 - q.u - q.v) * vel[c]
    t = (x[i] - old[i]) - dv; t = t - n * wp.dot(t, n); s = wp.length(t)
    if s > 1.0e-9: x[i] = x[i] - t * wp.min(1.0, rub * push / s)
    if x[i][1] < 0.004: x[i] = wp.vec3(x[i][0], 0.004, x[i][2])

@wp.kernel
def over(x: wp.array(dtype=wp.vec3), old: wp.array(dtype=wp.vec3), under: wp.uint64, xo: wp.array(dtype=wp.vec3), off: int, gap: float, deep: float, w: wp.array(dtype=wp.float32), dx: wp.array(dtype=wp.vec3), dn: wp.array(dtype=wp.float32), base: int, most: float):
    """A point of an outer garment against the cloth beneath it, which gives way by its share. Garments know which is over which, so a point that got through comes out again on its own side."""
    i = wp.tid() + off; q = wp.mesh_query_point_no_sign(under, x[i], deep)
    if not q.result: return
    mesh = wp.mesh_get(under); p = wp.mesh_eval_position(under, q.face, q.u, q.v); n = wp.mesh_eval_face_normal(under, q.face); d = x[i] - p; far = wp.dot(d, n)
    side = wp.length(d - n * far)
    if far >= gap or side > 0.004: return
    a = mesh.indices[q.face * 3]; b = mesh.indices[q.face * 3 + 1]; c = mesh.indices[q.face * 3 + 2]; u = q.u; v = q.v; r = 1.0 - u - v
    wa = w[base + a] * u * u + w[base + b] * v * v + w[base + c] * r * r; s = wp.min(gap - far, most) / (w[i] + wa)
    move = x[i] - old[i]; mu = (xo[base + a] - old[base + a]) * u + (xo[base + b] - old[base + b]) * v + (xo[base + c] - old[base + c]) * r
    t = move - mu; t = t - n * wp.dot(t, n); lt = wp.length(t); f = wp.vec3(0.0, 0.0, 0.0)
    if lt > 1.0e-9: f = t * wp.min(0.5, 0.3 * (gap - far) / lt)
    wp.atomic_add(dx, i, n * (s * w[i]) - f); wp.atomic_add(dn, i, 1.0)
    for_a = -n * s
    wp.atomic_add(dx, base + a, for_a * (w[base + a] * u)); wp.atomic_add(dn, base + a, 1.0)
    wp.atomic_add(dx, base + b, for_a * (w[base + b] * v)); wp.atomic_add(dn, base + b, 1.0)
    wp.atomic_add(dx, base + c, for_a * (w[base + c] * r)); wp.atomic_add(dn, base + c, 1.0)

@wp.kernel
def apart(grid: wp.uint64, x: wp.array(dtype=wp.vec3), old: wp.array(dtype=wp.vec3), rest: wp.array(dtype=wp.vec3), w: wp.array(dtype=wp.float32), of: wp.array(dtype=wp.int32), r: float, dx: wp.array(dtype=wp.vec3), dn: wp.array(dtype=wp.float32)):
    """Cloth does not pass through itself: points that were not beside each other when it was sewn keep a thread's room."""
    i = wp.hash_grid_point_id(grid, wp.tid()); p = x[i]; add = wp.vec3(0.0, 0.0, 0.0); n = float(0.0)
    for j in wp.hash_grid_query(grid, p, r):
        if j == i or of[i] != of[j]: continue
        d = p - x[j]; l = wp.length(d)
        if l >= r or l < 1.0e-7: continue
        lr = wp.length(rest[i] - rest[j])
        if lr < r * 2.2: continue
        add = add + d * ((r - l) / l * w[i] / (w[i] + w[j])); t = (p - old[i]) - (x[j] - old[j]); add = add - t * 0.1; n += 1.0
    if n > 0.0:
        wp.atomic_add(dx, i, add); wp.atomic_add(dn, i, n)

@wp.kernel
def give(x: wp.array(dtype=wp.vec3), dx: wp.array(dtype=wp.vec3), dn: wp.array(dtype=wp.float32)):
    i = wp.tid()
    if dn[i] > 0.0: x[i] = x[i] + dx[i] * (1.2 / wp.max(1.2, dn[i]))
    dx[i] = wp.vec3(0.0, 0.0, 0.0); dn[i] = 0.0

@wp.kernel
def end(x: wp.array(dtype=wp.vec3), old: wp.array(dtype=wp.vec3), v: wp.array(dtype=wp.vec3), dt: float):
    i = wp.tid(); v[i] = (x[i] - old[i]) / dt

@wp.kernel
def normals_a(x: wp.array(dtype=wp.vec3), t: wp.array(dtype=wp.vec3i), n: wp.array(dtype=wp.vec3)):
    k = wp.tid(); q = t[k]; c = wp.cross(x[q[1]] - x[q[0]], x[q[2]] - x[q[0]])
    wp.atomic_add(n, q[0], c); wp.atomic_add(n, q[1], c); wp.atomic_add(n, q[2], c)
@wp.kernel
def normals_b(n: wp.array(dtype=wp.vec3)):
    i = wp.tid(); n[i] = wp.normalize(n[i])
@wp.kernel
def part(x: wp.array(dtype=wp.vec3), off: int, out: wp.array(dtype=wp.vec3)):
    i = wp.tid(); out[i] = x[off + i]


# ---- getting ready --------------------------------------------------------------------------------------------------
def coloured(items, N):
    """Sort constraints into colours: in one colour no two share a point. Returns the order and where each colour starts."""
    used = [0] * N; col = np.zeros(len(items), np.int32)
    for k, it in enumerate(items.tolist()):
        m = 0
        for i in it: m |= used[i]
        c = 0
        while m >> c & 1: c += 1
        for i in it: used[i] |= 1 << c
        col[k] = c
    order = np.argsort(col, kind='stable'); return order, np.concatenate([[0], np.cumsum(np.bincount(col))])


def cut(h, a):
    """What the solver needs of one garment: threads with their length on the flat piece, folds, and what each point weighs."""
    T, G, panel = a['triangles'].astype(np.int64), a['grain'], a['panel']; N = len(a['positions']); F = [p['made']['fabric'] for p in h['panels']]
    get = lambda k: np.array([f[k] for f in F], np.float64)[panel]
    e1, e2 = G[:, 1] - G[:, 0], G[:, 2] - G[:, 0]; area = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    mass = np.zeros(N); span = np.zeros(N)
    for k in range(3): np.add.at(mass, T[:, k], area * get('weight') / 3); np.add.at(span, T[:, k], area / 3)
    mass = np.maximum(mass, 1e-6); span = np.maximum(span, 1e-7)
    half = {}
    for t, tri in enumerate(T.tolist()):
        for k in range(3):
            i, j = tri[k], tri[(k + 1) % 3]; half.setdefault((min(i, j), max(i, j)), []).append((t, k))
    E, L, C, H, K, B = [], [], [], [], [], []; stretch, stiff = get('stretch'), get('stiffness')
    free = np.zeros(N, bool)
    for (i, j), ts in half.items():
        ls = [np.linalg.norm(G[t, (k + 1) % 3] - G[t, k]) for t, k in ts]; s = np.mean([stretch[t] for t, _ in ts])
        E.append((i, j)); L.append(np.mean(ls)); C.append(1 / (3000.0 * (1 - s) ** 2 + 60.0))
        if len(ts) == 1: free[i] = free[j] = True
        if len(ts) != 2: continue
        (t, k), (u, m) = ts; o, p = int(T[t][(k + 2) % 3]), int(T[u][(m + 2) % 3])
        if o == p: continue
        def cots(t, k):  # the angles at both ends of the edge, on the flat piece; at `i` first
            A, Bq, O = G[t, k], G[t, (k + 1) % 3], G[t, (k + 2) % 3]
            f = lambda c, x, y: np.dot(x - c, y - c) / max(1e-9, abs((x - c)[0] * (y - c)[1] - (x - c)[1] * (y - c)[0]))
            ca, cb = f(A, Bq, O), f(Bq, A, O); return (ca, cb) if T[t][k] == i else (cb, ca)
        (ai, aj), (bi, bj) = cots(t, k), cots(u, m); q = np.clip([aj + bj, ai + bi, -(ai + aj), -(bi + bj)], -12, 12); q[1] -= q.sum()
        st = np.mean([stiff[t], stiff[u]]); seam = panel[t] != panel[u]; bend = 10 ** (-5.6 + 2.2 * st) * (3.0 if seam else 1.0)
        H.append((i, j, o, p)); K.append(q); B.append((area[t] + area[u]) / (3 * bend))
    return dict(E=np.array(E), L=np.array(L), C=np.array(C), H=np.array(H), K=np.array(K), B=np.array(B), mass=mass, span=span, free=free, T=T, life=float(np.mean(get('life'))))


def arms_out(bones, names, deg):
    """The same stance with the arms lifted away from the sides by `deg`."""
    B = bones.copy(); kids = lambda s: [i for i, n in enumerate(names) if n.endswith('_' + s) and any(q in n for q in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]
    for s in 'lr':
        o = B[names.index('upperarm_' + s), 3, :3].copy(); sg = 1 if o[0] > B[names.index('pelvis'), 3, 0] else -1; a = np.radians(deg) * sg; R = np.eye(4, dtype=np.float32); R[0, 0] = R[1, 1] = np.cos(a); R[0, 1] = np.sin(a); R[1, 0] = -np.sin(a)  # as columns of a row-vector matrix
        for i in kids(s): M = B[i].copy(); M[3, :3] -= o; M = M @ R; M[3, :3] += o; B[i] = M
    return B


def simulate(folder, outfit, substeps=40, frames=None, gap=0.0045, quiet=False):
    show = json.load(open(f'{folder}/show.json')); o = next(x for x in show['outfits'] if x['id'] == outfit)
    fh, fig = load(f'{folder}/figure'); wh, walk = load(f'{folder}/walk-{outfit}'); names = wh['names']; bones = walk['bones']; per = wh['fps'] // FPS
    parts = [load(f'{folder}/{g["file"]}') for g in o['garments']]; cuts = [cut(h, a) for h, a in parts]; sizes = [len(a['positions']) for _, a in parts]; offs = np.concatenate([[0], np.cumsum(sizes)]); N = int(offs[-1])
    cat = lambda k, shift=False: np.concatenate([c[k] + (offs[i] if shift else 0) for i, c in enumerate(cuts)])
    E, L, C, H, K, B = cat('E', True), cat('L'), cat('C'), cat('H', True), cat('K'), cat('B'); mass = cat('mass'); T = cat('T', True)
    oe, ce = coloured(E, N); oh, ch = coloured(H, N); E, L, C, H, K, B = E[oe], L[oe], C[oe], H[oh], K[oh], B[oh]
    spacing = float(np.median(L)); X0 = np.concatenate([a['positions'] for _, a in parts])
    d = 'cuda:0'; f32 = lambda a: wp.array(np.asarray(a, np.float32), dtype=wp.float32, device=d); v3 = lambda a: wp.array(np.asarray(a, np.float32), dtype=wp.vec3, device=d)
    x, old, v, nrm = v3(X0), v3(X0), v3(X0 * 0), v3(X0 * 0); rest, w = v3(X0), f32(1 / mass); per_area = f32(mass / cat('span'))
    dx, dn = v3(X0 * 0), f32(np.zeros(N)); tri = wp.array(T.astype(np.int32), dtype=wp.vec3i, device=d); of = wp.array(np.repeat(np.arange(len(parts)), sizes).astype(np.int32), device=d)
    we, wl, wc = wp.array(E.astype(np.int32), dtype=wp.vec2i, device=d), f32(L), f32(C); wh_, wk, wb = wp.array(H.astype(np.int32), dtype=wp.vec4i, device=d), wp.array(K.astype(np.float32), dtype=wp.vec4, device=d), f32(B)
    # how tightly each point is held to the body: a waistband firmly, a neckline a little, the rest only where it would slip off
    hold = []
    for (h, a), c in zip(parts, cuts):
        g = a['hold'].copy(); y = a['positions'][:, 1]; band = np.zeros(len(g), bool)
        if h['kind'] in ('skirt', 'trousers'): band = y > y.max() - 0.03; g[~band] = np.inf; g[band] = np.minimum(g[band], 0.008)
        else: loose = ~c['free']; g[loose] = np.inf; g[c['free'] & np.isfinite(g)] = g[c['free'] & np.isfinite(g)] * 1.5 + 0.004; g[(y < y.max() - 0.16)] = np.inf
        near = np.isfinite(g) & (g < 50)
        if near.any() and h['kind'] not in ('skirt', 'trousers'):
            dist, i = cKDTree(a['positions'][near]).query(a['positions']); soft = ~near & (dist < 0.035); g[soft] = g[near][i[soft]] + dist[soft] * 0.6
        hold.append(np.where(np.isfinite(g), g, 99))
    hold = f32(np.concatenate(hold)); hidx = wp.array(np.concatenate([a['skinIndex'] for _, a in parts]).astype(np.int32), dtype=wp.int32, device=d); hwgt = f32(np.concatenate([a['skinWeight'] for _, a in parts])); sleeved = wp.array(np.concatenate([np.full(n, int(h['sleeves'])) for (h, _), n in zip(parts, sizes)]).astype(np.int32), device=d)
    gaps = f32(np.concatenate([np.full(n, gap + 0.0035 * i) for i, n in enumerate(sizes)]))
    # the body: once with its arms and once without
    FT = fig['triangles'].astype(np.int32); dom = fig['skinIndex'][np.arange(len(fig['skinIndex'])), fig['skinWeight'].argmax(1)]; isarm = np.array([any(q in n for q in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) for n in names])[dom]
    inv_bind = np.swapaxes(fig['bind'], -1, -2).astype(np.float64); inv_stand = np.linalg.inv(np.swapaxes(fig['standing'], -1, -2).astype(np.float64)); M4 = lambda m: wp.array(m.astype(np.float32), dtype=wp.mat44, device=d)
    bp, bv = v3(fig['rest']), v3(fig['rest'] * 0); brest = v3(fig['rest']); bi = wp.array(fig['skinIndex'].astype(np.int32), dtype=wp.int32, device=d); bw = f32(fig['skinWeight'])
    def pose(b, first=0):
        m = np.swapaxes(b, -1, -2).astype(np.float64); wp.launch(skin_body, len(fig['rest']), [brest, bi, bw, M4(m @ inv_bind), bp, bv, first], device=d); return M4(m @ inv_stand)
    pose(bones[0], 1); whole = wp.Mesh(bp, wp.array(FT.ravel(), dtype=wp.int32, device=d)); trunk = wp.Mesh(bp, wp.array(FT[~isarm[FT].any(1)].ravel(), dtype=wp.int32, device=d))
    under = [wp.Mesh(v3(a['positions']), wp.array(c['T'].astype(np.int32).ravel(), dtype=wp.int32, device=d)) for (_, a), c in zip(parts[:-1], cuts[:-1])]
    grid = wp.HashGrid(96, 128, 96, device=d); room = min(spacing * 0.9, 0.0062)
    calm = 0.35 + 0.9 * (1 - np.mean([c['life'] for c in cuts])); dt = 1 / FPS / substeps; dt2 = dt * dt

    # --- what happens: first it is put on, with the arms moved out of the skirt and back beside it, then the walk
    dress = []; n0 = 24, 16, 22, 24  # frames: hang, arms out, hang, arms down
    ease = lambda t: t * t * (3 - 2 * t)
    for k in range(n0[0]): dress.append((bones[0], 0))
    for k in range(n0[1]): dress.append((arms_out(bones[0], names, 50 * ease((k + 1) / n0[1])), 0))
    for k in range(n0[2]): dress.append((arms_out(bones[0], names, 50), 1))
    for k in range(n0[3]): dress.append((arms_out(bones[0], names, 50 * (1 - ease((k + 1) / n0[3]))), 1))
    nw = min(wh['frames'] // per, frames or 10 ** 9); todo = len(dress) + nw; out = np.zeros((nw, N, 3), np.float32); t0 = time.time(); prev = bones[0]; worst = []; kept = [X0.copy()]
    for f in range(todo):
        putting = f < len(dress); g = f - len(dress); early = f < n0[0] + 4
        # put on slowly, as a dresser would: what was sewn a little too near or too far finds its place without a jump. In the pose the air is still.
        still = 90.0 if early else 6.0 if putting else 2.5 * float(np.interp(g * per, [wh['poseAt'] - 24, wh['poseAt'] + 40, wh['turnAt'] - 10, wh['turnAt'] + 20], [0, 1, 1, 0]))
        for s in range(substeps):
            u = (s + 1) / substeps
            if putting: b = prev + (dress[f][0] - prev) * u; arms = dress[f][1]
            else: t = min((g - 1 + u) * per, len(bones) - 1.001) if g else 0.0; i = int(t); b = bones[i] + (bones[i + 1] - bones[i]) * (t - i); arms = 1
            H4 = pose(b); whole.refit(); trunk.refit()
            wp.launch(begin, N, [x, old, v, nrm, per_area, wp.vec3(0.0, 0.0, 0.0), 0.35, float(calm + still), dt], device=d)
            for a_, z in zip(ce[:-1], ce[1:]): wp.launch(threads, int(z - a_), [x, w, we, wl, wc, int(a_), dt2], device=d)
            for a_, z in zip(ch[:-1], ch[1:]): wp.launch(folds, int(z - a_), [x, w, wh_, wk, wb, int(a_), dt2], device=d)
            if s % 2 == 0: grid.build(x, room)
            wp.launch(apart, N, [grid.id, x, old, rest, w, of, room, dx, dn], device=d); wp.launch(give, N, [x, dx, dn], device=d)
            for q, m in enumerate(under):
                wp.launch(part, sizes[q], [x, int(offs[q]), m.points], device=d); m.refit(); wp.launch(over, int(N - offs[q + 1]), [x, old, m.id, x, int(offs[q + 1]), 0.0035, 0.03 if early else 0.014, w, dx, dn, int(offs[q]), 0.0006 if early else 0.01], device=d); wp.launch(give, N, [x, dx, dn], device=d)
            wp.launch(held, N, [x, rest, hidx, hwgt, hold, H4, 1.0], device=d)
            wp.launch(on_skin, N, [x, old, sleeved, whole.id, trunk.id, bv, arms, gaps, 0.45], device=d)
            wp.launch(end, N, [x, old, v, dt], device=d)
            if s % 8 == 0: nrm.zero_(); wp.launch(normals_a, len(T), [x, tri, nrm], device=d); wp.launch(normals_b, N, [nrm], device=d)
        if putting:
            prev = dress[f][0]
            if os.environ.get('DRESSING'): kept.append(x.numpy().copy())
        else: out[g] = x.numpy()
        if f % 48 == 0 or f == todo - 1:
            X = x.numpy(); l = np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1) / np.maximum(L, 1e-6); worst.append(float(np.percentile(l, 99)))
            if not quiet: print(f'frame {f - len(dress):4d}/{nw}  thread stretch 50% {np.percentile(l, 50):.3f} 99% {worst[-1]:.3f} max {l.max():.2f}  low {X[:, 1].min():.2f}  {time.time() - t0:.0f} s', flush=True)
            if not np.isfinite(X).all(): raise SystemExit('the cloth blew up')
    if os.environ.get('DRESSING'): kept = np.array(kept); np.savez(f'{folder}/{outfit}-cloth.npz', bones=np.array([bones[0]] + [b for b, _ in dress]), **{f'g{i}': kept[:, offs[i]:offs[i + 1]] for i in range(len(parts))}); return kept
    np.savez(f'{folder}/{outfit}-cloth.npz', bones=bones[: nw * per : per], **{f'g{i}': out[:, offs[i]:offs[i + 1]] for i in range(len(parts))}); return out


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('folder'); a.add_argument('outfit', nargs='?'); a.add_argument('--substeps', type=int, default=40); a.add_argument('--frames', type=int); a = a.parse_args()
    for o in json.load(open(f'{a.folder}/show.json'))['outfits']:
        if a.outfit in (None, o['id']): print(o['name']); simulate(a.folder, o['id'], a.substeps, a.frames)
