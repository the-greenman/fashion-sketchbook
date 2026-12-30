"""Puts a recorded walk on the figure, in place of the one export.ts writes.

    python show/walk.py <folder> <folder of recordings> [--outfit id] [--take left|right] [--at a,b]

One person walked for this recording, in one uncut take: down the runway, round, and away. `TAKES` says which part is used; "right" is the same
take mirrored. It is fitted to her: the turning is carried over bone by bone in the world (so other proportions do no harm), the travel is scaled
to her legs, and a foot that is down stays exactly where it is (two-bone legs). `arms` holds the arms clear of the clothes: much less than
.11 and a hand can catch an open coat. `apart` sets each foot down that much further out, in metres: a figure with narrow hips and long legs would cross them.
Recording: Open Motion Project, ACCAD, The Ohio State University, CC BY 3.0 (credit it). `routine` and `steer` join separate clips instead; the film does not use them.
"""
import argparse, json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d as smooth
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender'))
import bvh, common
FPS = 96
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
ease = lambda u: (lambda c: c * c * (3 - 2 * c))(np.clip(u, 0, 1))


def turning(a, b):
    """The least turn that takes direction a to b, as matrices (..., 3, 3)."""
    a, b = np.broadcast_arrays(unit(a), unit(b)); v = np.cross(a, b); c = (a * b).sum(-1); K = np.zeros(a.shape[:-1] + (3, 3)); K[..., 0, 1], K[..., 0, 2], K[..., 1, 2] = -v[..., 2], v[..., 1], -v[..., 0]; K = K - np.swapaxes(K, -1, -2)
    return np.eye(3) + K + K @ K / np.maximum(1 + c, 1e-6)[..., None, None]


class Clip:
    """A recording at FPS, y up, told from her own hips: turns with the hips' heading taken out, and how fast that heading and the hips themselves go."""
    def __init__(k, path, speed=1., a=0, b=None, hold=None, mirror=False):
        n, par, P, G, dt = bvh.fk(path); other = [n.index(x.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')) if ('Left' in x or 'Right' in x) else i for i, x in enumerate(n)]; flip = np.array([-1., 1., 1.])
        if mirror: P = P[:, other] * flip; G = G[:, other] * flip[:, None] * flip
        k.n, k.J = n, bvh.joints(n); J = k.J; t = np.arange(len(P)) * dt; b = min(b or t[-1], t[-1])
        rate = lambda x: speed * (hold[2] + (1 - hold[2]) * (1 - ease((x - hold[0]) / .25) * ease((hold[1] - x) / .25)) if hold else 1.)  # `hold`: (from, to, how fast): she stands there longer
        u = [a]
        while u[-1] < b: u.append(u[-1] + rate(u[-1]) / FPS)
        u = np.array(u[:-1]); k.t = u; fine = .55 * dt * FPS / speed; R = np.stack([Slerp(t, Rot.from_matrix(G[:, j]))(u).as_matrix() for j in range(len(n))], 1); X = np.stack([np.interp(u, t, P[:, j, c]) for j in range(len(n)) for c in range(3)], 1).reshape(len(u), len(n), 3)
        if dt > .02: X = smooth(X, fine, axis=0); q, _, r = np.linalg.svd(smooth(R, fine, axis=0)); R = q @ r  # a slow camera's steps
        leg = np.median(np.linalg.norm(X[:, J['hipl']] - X[:, J['kneel']], axis=1) + np.linalg.norm(X[:, J['kneel']] - X[:, J['ankl']], axis=1)); X = X / leg; h = np.unwrap(np.arctan2(R[:, 0, 0, 2], R[:, 0, 2, 2])); C = yaw(-h)
        k.R = np.einsum('fij,fajk->faik', C, R); k.rel = np.einsum('fij,faj->fai', C, (X - X[:, :1] * [1, 0, 1])); k.v = np.einsum('fij,fj->fi', C, np.gradient(X[:, 0], axis=0)) * [1, 0, 1]; k.w = np.gradient(h); k.h = h; k.x = X[:, 0]
        k.go = np.linalg.norm(smooth(np.gradient(X[:, 0] * [1, 0, 1], axis=0), .25 * FPS, axis=0), axis=1) * FPS / speed; d = smooth(np.gradient(X[:, 0], axis=0), .3 * FPS, axis=0); k.way = np.unwrap(np.arctan2(d[:, 0], d[:, 2]))
        arms = np.maximum(X[:, J['wril'], 1] - X[:, J['shol'], 1], X[:, J['wrir'], 1] - X[:, J['shor'], 1]); k.ok = arms < -.25  # not the T they stand in between takes
        body = k.rel.reshape(len(u), -1); k.f = np.concatenate([body, np.gradient(body, axis=0) * 14, k.v * 20, k.w[:, None] * 12], 1)
        off = bvh.load(path)[2]; k.rest = np.zeros((len(n), 3))
        for j in range(len(n)): k.rest[j] = off[j] + (k.rest[par[j]] if par[j] >= 0 else 0)
        if mirror: k.rest = k.rest[other] * flip
    at = lambda k, s: int(np.searchsorted(k.t, s))


yaw = lambda h: Rot.from_rotvec(np.atleast_1d(h)[:, None] * [0., 1., 0.]).as_matrix()
H = int(.14 * FPS)  # half of a join


def brisk(k):
    """Its straight, brisk stretches, longest first."""
    ok = k.ok & (k.go > .72 * np.percentile(k.go, 80)); out = []; i = 0
    while i < len(ok):
        j = i
        while j < len(ok) and ok[j] and np.ptp(k.way[i:j + 1:12]) < .32: j += 1
        if j - i > 1.9 * FPS: out.append((i, j)); i = j
        i += FPS // 8
    return sorted(out, key=lambda x: x[0] - x[1])


def best(A, ia, B, ib, extra=0):
    """The two moments most alike: (where to leave A, where to come into B, how unlike)."""
    fa, fb = A.f[ia], B.f[ib]; D = np.sqrt(np.maximum(0, (fa ** 2).sum(1)[:, None] + (fb ** 2).sum(1)[None] - 2 * fa @ fb.T)); C = D + extra; i, j = np.unravel_index(C.argmin(), C.shape); return ia[i], ib[j], D[i, j]


def routine(W, S, stop, down, back):
    """Pieces (clip, from, to): she walks `down` seconds, comes to a stop and stands as in S, turns, and walks `back` seconds."""
    runs = brisk(W); pieces = []; used = np.zeros(len(W.t)); notes = []
    def on(k, start, secs, to=None):  # walk on, from one stretch to the next
        total = 0
        while True:
            i0, i1 = next((r for r in runs if r[0] <= start < r[1]), (start, min(len(W.t), start + 2 * FPS))); ia = np.arange(start + int(.9 * FPS), i1 - H, 2)
            if not len(ia): ia = np.array([max(start + 2 * H, i1 - H - 1)])
            if total + (i1 - start) > secs * FPS:
                if to is None: pieces.append((W, start, min(i1, start + int(secs * FPS - total) + 2 * H))); return
                e, j, d = best(W, ia, *to); notes.append(('stop', d)); pieces.append((W, start, e + H)); return j - H
            ib = np.concatenate([np.arange(r[0] + H, r[1] - int(1.4 * FPS), 2) for r in runs if r[1] - r[0] > 1.7 * FPS]); same = (np.abs(ib[None] - ia[:, None]) < .6 * FPS) * 9; e, j, d = best(W, ia, W, ib, same + used[ib][None]); notes.append(('step', d)); pieces.append((W, start, e + H)); total += e - start; used[max(0, j - FPS // 2):j + FPS // 2] += .15; start = j - H
    s0, s1, s2 = (S.at(x) for x in stop); start = on(W, runs[0][0], down, (S, np.arange(s0, s1)))
    # out of the stand: into a turn of the walk that ends the other way about and goes on straight
    base = S.h[s2 - FPS // 4]; ia = np.arange(s2, min(len(S.t) - H, s2 + int(2.2 * FPS)), 2); ib = np.arange(H, len(W.t) - int(4 * FPS), 2); far = {}
    for r in runs: far.update({int(x): r for x in ib if 0 < r[0] - x < 2.4 * FPS or r[0] <= x < r[1] - 1.6 * FPS})
    good = np.array([int(x) in far and W.ok[x:x + 3 * FPS].all() for x in ib]); ib = ib[good]; end = np.array([np.median(W.way[max(far[int(x)][0], x):max(far[int(x)][0], x) + FPS]) - W.h[x] for x in ib]); turn = (S.h[ia] - base)[:, None] + end[None]; off = np.abs(np.abs(turn) - np.pi)
    e, j, d = best(S, ia, W, ib, np.maximum(0, off - .35) * 3 + .08 * (ia - ia[0])[:, None] / FPS); notes.append(('turn', d)); pieces.append((S, start, e + H)); a, b = np.flatnonzero(ia == e)[0], np.flatnonzero(ib == j)[0]; print('turn of', round(np.degrees(turn[a, b])), 'degrees, left the stand', round((e - s2) / FPS, 2), 's after it, into', round(W.t[j], 2)); r = far[int(j)]; pieces.append((W, j - H, max(r[0], j) + FPS)); pieces[-1] = (W, j - H, r[0] + 1) if r[0] > j else None
    if pieces[-1] is None: pieces.pop(); on(W, j - H, back)
    else:
        k = len(pieces); on(W, r[0], back); _, s, e = pieces[k]; pieces[k - 1:k + 1] = [(W, j - H, e)]
    print('joins, how unlike:', [(n, round(float(d), 2)) for n, d in notes]); return pieces


def laid(pieces):
    """The pieces as one: turns, hips and joints in the world, and where each piece begins."""
    keys = ('R', 'rel', 'v', 'w'); out = None; w = ease(np.linspace(0, 1, 2 * H)); begins = []
    for k, s, e in pieces:
        p = {x: getattr(k, x)[s:e] for x in keys}
        if out is None: out = p; begins.append(0); continue
        begins.append(len(out['w']) - H); A, B = out['R'][-2 * H:], p['R'][:2 * H]; d = Rot.from_matrix((np.swapaxes(A, -1, -2) @ B).reshape(-1, 3, 3)).as_rotvec().reshape(2 * H, -1, 3) * w[:, None, None]; M = A @ Rot.from_rotvec(d.reshape(-1, 3)).as_matrix().reshape(A.shape)
        for x in keys: u = w.reshape(-1, *[1] * (p[x].ndim - 1)); m = M if x == 'R' else out[x][-2 * H:] * (1 - u) + p[x][:2 * H] * u; out[x] = np.concatenate([out[x][:-2 * H], m, p[x][2 * H:]])
    return out, begins


def steer(o, turn_from, turn_to):
    """Straight down the middle, and straight back: where the way she goes wanders, all of her is turned a little, slowly."""
    F = len(o['w']); h = np.cumsum(o['w']); go = np.einsum('fij,fj->fi', yaw(h), o['v']); g = smooth(go, .45 * FPS, axis=0); s = np.linalg.norm(g, axis=1) * FPS; way = np.unwrap(np.arctan2(g[:, 0], g[:, 2])); ok = (s > .5) & ((np.arange(F) < turn_from) | (np.arange(F) > turn_to)); k = np.arange(F)
    first = k[ok & (k < turn_from)]; sign = np.sign(np.median(way[ok & (k > turn_to)]) - np.median(way[first])); goal = np.where(k < turn_from, 0, sign * np.pi); err = np.interp(k, k[ok], (goal - way)[ok]); err = smooth(err, .5 * FPS); h = h + err; v = np.einsum('fij,fj->fi', yaw(err), go); p = np.cumsum(v, 0); p[:, 0] -= smooth(p[:, 0], 1.3 * FPS); C = yaw(h)
    R = np.einsum('fij,fajk->faik', C, o['R']); X = np.einsum('fij,faj->fai', C, o['rel']) + p[:, None] * [1, 0, 1]; print('turned to keep straight by at most', round(np.degrees(np.abs(err - np.median(err[first])).max())), 'degrees'); return R, X, h


def one_take(k, a, b):
    """One recording from second a to second b and nothing done to it but turned to go down the runway: where she slows, how she comes round and when she
    leaves are hers. Also gives when she begins to come round, and when she is on her way back."""
    i, j = k.at(a), min(k.at(b), len(k.t)); x = k.x[i:j] * [1, 0, 1]; h = k.h[i:j].copy(); g = smooth(np.gradient(x, axis=0), .3 * FPS, axis=0); way = np.unwrap(np.arctan2(g[:, 0], g[:, 2])); hs = smooth(h, .25 * FPS); d = np.abs(hs - np.median(hs[:FPS]))
    far = np.median(d[-FPS // 2:]); F1 = int(np.argmax(d > .12 * far)); F2 = int(np.argmax(d > .9 * far)); go = x[max(F1 - FPS // 2, 1)] - x[0]; t = -np.arctan2(go[0], go[2]); C = yaw(t)[0]; h += t; p = (x - x[0]) @ C.T; p[:, 0] -= np.median(p[:F1, 0])
    H_ = yaw(h); R = np.einsum('fij,fajk->faik', H_, k.R[i:j]); X = np.einsum('fij,faj->fai', H_, k.rel[i:j]) + p[:, None]; print('one take of %.1f s: comes round from %.1f to %.1f s, by %d degrees, and goes back %.2f m to the side' % ((j - i) / FPS, F1 / FPS, F2 / FPS, np.degrees(h[-1] - h[0]), p[-1, 0] - p[0, 0])); return R, X, h, F1, F2


def fit(folder, outfit, clip, stop, speed=1.12, width=.25, down=6., hold=2.6, back=4.5, sway=1., turnout=.06, arms=.1, gait=1.5, apart=0., mirror=False, settle=1.6, start=1.0):
    fh, fig = common.load(f'{folder}/figure'); names = fh['names']; I = names.index; bind = np.linalg.inv(np.swapaxes(fig['bind'], 1, 2).astype(float)); stand = np.swapaxes(fig['standing'], 1, 2).astype(float); wh = json.load(open(f'{folder}/walk-{outfit}.json')); PAR = parents(names)
    whole = len(stop) == 2
    if whole:
        W = Clip(clip, speed, mirror=mirror); n, J, rest = W.n, W.J, W.rest; R, X, heading, F1, F2 = one_take(W, *stop)
    else:
        path, s0, s1, s2 = stop; a, z = s1 + .45, s2 - .05; W = Clip(clip, speed); S_ = Clip(path, speed, s0 - 1.5, s2 + 5, (a, z, (z - a) / (hold * speed))); n, J, rest = W.n, W.J, W.rest
        pieces = routine(W, S_, (s0, s1, s2), down, back); o, begins = laid(pieces); at = next(i for i, p in enumerate(pieces) if p[0] is S_); F1 = begins[at] + S_.at(s1 + .3) - pieces[at][1]; F2 = begins[at] + S_.at(s2) - pieces[at][1]; R, X, heading = steer(o, F1, F2 + int(2.2 * FPS))
    F0 = int((settle + start) * FPS); F = len(R) + int(settle * FPS); S = lambda *o: bvh.pick(n, *o)
    side = lambda s: 'Left' if s == 'l' else 'Right'; B0, p0 = stand[:, :3, :3], stand[:, :3, 3]; bone = lambda j, k: rest[k] - rest[j]; Q = np.zeros((len(R), len(names), 3, 3))
    # a foot is down when it is low and slow in the recording
    down = {}
    for s in 'lr':
        w = []
        for part in ('ank', 'toe'):
            x = X[:, J[part + s]]; v = np.linalg.norm(np.gradient(smooth(x, 2, axis=0), axis=0), axis=1) * FPS; w.append(ease((.55 - v) / .3) * ease((np.percentile(x[:, 1], 5) + .075 - x[:, 1]) / .03))
        down[s] = np.stack(w)
    spine = [S('Hips'), S('LowerBack', 'Chest', 'ToSpine'), S('Spine', 'Chest2'), S('Spine1', 'Chest4')]; nk, hd = S('Neck1', 'Neck'), S('Head')
    C = yaw(heading); own = lambda j: np.einsum('fji,fjk->fik', C, R[:, j]); walking = np.r_[0:max(F1 - FPS, FPS)]; level = lambda j: np.einsum('fij,fjk->fik', C, own(j) @ Rot.from_matrix(own(j)[walking]).mean().inv().as_matrix())  # how it moves about its own middle: people differ in how they stand, and she stands straight
    for b_, j, k in (('pelvis', spine[0], np.array([1, gait, gait])), ('spine_01', spine[1], 1), ('spine_02', spine[2], 1), ('spine_03', spine[3], np.array([1, 1 + (gait - 1) * .7, 1 + (gait - 1) * .7])), ('neck_01', nk, .8), ('head', hd, .7)): Q[:, I(b_)] = np.einsum('fij,fjk->fik', C, Rot.from_rotvec(Rot.from_matrix(np.einsum('fji,fjk->fik', C, level(j))).as_rotvec() * k).as_matrix()) @ B0[I(b_)]
    # standing, nobody is even: her weight goes over one hip, that hip rises, the shoulders answer. And she breathes, all the time
    k_ = np.arange(len(R)); lean = ease((k_ - F1 + .3 * FPS) / (.9 * FPS)) * ease((F2 - k_ + .1 * FPS) / (.7 * FPS)) * (not whole); shiver = .75 + .25 * np.sin(2 * np.pi * k_ / FPS / 5.3); breath = np.sin(2 * np.pi * k_ / FPS / 3.4); other = ease((k_ - F1 + 1. * FPS) / (.6 * FPS)) * ease((F2 + 2.6 * FPS - k_) / (.6 * FPS))
    def turned(b_, axis, much): Q[:, I(b_)] = np.einsum('fij,fjk->fik', C, np.einsum('fij,fkj->fik', Rot.from_rotvec(np.asarray(axis, float)[None] * much[:, None]).as_matrix(), C)) @ Q[:, I(b_)]
    for b_, much in (('pelvis', .09), ('spine_01', .035), ('spine_02', -.01), ('spine_03', -.05), ('neck_01', -.015), ('head', .02)): turned(b_, (0, 0, 1), much * lean * shiver)
    for b_, much in (('spine_03', -.010), ('neck_01', .004)): turned(b_, (1, 0, 0), much * breath)
    look = lean * np.interp(k_, [F1, F1 + .8 * FPS, F1 + 1.7 * FPS, F2], [0, -.16, .10, 0]); look = smooth(look, .16 * FPS); turned('neck_01', (0, 1, 0), look * .4); turned('head', (0, 1, 0), look)
    for s in 'lr':
        up, lo, ha = S(side(s) + 'Arm', side(s) + 'Shoulder'), S(side(s) + 'ForeArm', side(s) + 'Elbow'), S(side(s) + 'Hand', side(s) + 'Wrist')
        c = I('clavicle_' + s); Q[:, c] = Q[:, I('spine_03')] @ B0[I('spine_03')].T @ B0[c]
        for b_, e_, j, k in (('upperarm_', 'lowerarm_', up, lo), ('lowerarm_', 'hand_', lo, ha), ('thigh_', 'calf_', J['hip' + s], J['knee' + s]), ('calf_', 'foot_', J['knee' + s], J['ank' + s])):
            i, e = I(b_ + s), I(e_ + s); d = p0[e] - p0[i]; Q[:, i] = R[:, j] @ turning(d, bone(j, k)) @ B0[i]
        near = .06 if whole and s == ('l' if mirror else 'r') else 0  # the arm she carries closer
        out_ = np.einsum('fij,jk,flk->fil', C, Rot.from_euler('z', arms + near if s == 'l' else -arms - near).as_matrix(), C)  # clear of the skirt
        for b_ in ('upperarm_', 'lowerarm_'): Q[:, I(b_ + s)] = out_ @ Q[:, I(b_ + s)]
        # a hand hangs from the forearm as it does when she stands, and comes a moment after it: a wrist is loose
        h, fo_ = I('hand_' + s), Q[:, I('lowerarm_' + s)]; late = np.maximum(np.arange(len(fo_)) - int(.09 * FPS), 0); d = Rot.from_matrix(np.swapaxes(fo_, -1, -2) @ fo_[late]).as_rotvec() * .5; Q[:, h] = fo_ @ Rot.from_rotvec(d).as_matrix() @ B0[I('lowerarm_' + s)].T @ B0[h]
        f, t = I('foot_' + s), I('ball_' + s); flat = down[s].min(0) > .5; Rf = R[:, J['ank' + s]]; own_f = np.einsum('fji,fjk->fik', C, Rf); m = flat & (np.arange(len(flat)) < F1); Q[:, f] = np.einsum('fij,fjk->fik', C, own_f @ Rot.from_matrix(own_f[m]).mean().inv().as_matrix()) @ Rot.from_euler('y', turnout if s == 'l' else -turnout).as_matrix() @ B0[f]; Q[:, t] = Q[:, f] @ B0[f].T @ B0[t]
    fingers = [i for i, x in enumerate(names) if x[:-5] in ('index', 'middle', 'ring', 'pinky', 'thumb')]
    for i in fingers: h = I('hand_' + names[i][-1]); Q[:, i] = Q[:, h] @ B0[h].T @ B0[i]
    Q[:, 0] = np.eye(3); L = np.array([B0[PAR[i]].T @ (p0[i] - p0[PAR[i]]) if PAR[i] >= 0 else p0[i] for i in range(len(names))])
    leg = np.linalg.norm(p0[I('thigh_l')] - p0[I('calf_l')]) + np.linalg.norm(p0[I('calf_l')] - p0[I('foot_l')]); hips = X[:, 0] * leg; hips[:, 0] = hips[:, 0] * sway - .038 * lean * shiver
    def place(Q, hips):
        P = np.zeros((len(Q), len(names), 3)); P[:, I('pelvis')] = hips
        for i in range(2, len(names)): P[:, i] = P[:, PAR[i]] + np.einsum('fij,j->fi', Q[:, PAR[i]], L[i])
        return P
    P = place(Q, hips); sole = np.minimum.reduce([np.where(down[s][0] > .5, P[:, I('foot_' + s), 1] - p0[I('foot_' + s), 1], 9) for s in 'lr']); hips[:, 1] -= np.median(sole[sole < 8]); P = place(Q, hips); goals = {}
    for turn, s in ((k, s) for k in range(2) for s in 'lr'):
        if turn == 1 and s == 'l':
            need = np.zeros(len(P))
            for T, th, far in goals.values(): v = P[:, th] - T; need = np.maximum(need, v[:, 1] - np.sqrt(np.maximum(0, (far * .9985) ** 2 - v[:, 0] ** 2 - v[:, 2] ** 2)))
            from scipy.ndimage import maximum_filter1d; low = smooth(maximum_filter1d(np.maximum(need, 0), 9), 5); print('hips lowered by at most', round(low.max() * 1000), 'mm, mostly', round(float(np.median(low)) * 1000)); hips[:, 1] -= low; P = place(Q, hips)
        th, ca, fo, ba = (I(x + s) for x in ('thigh_', 'calf_', 'foot_', 'ball_')); d = down[s].max(0); T = P[:, fo].copy(); mid = smooth(hips[:, 0], .8 * FPS); T[:, 0] = mid + (T[:, 0] - mid) * (width + (1 - width) * other); T += np.einsum('fij,j->fi', C, [apart if s == 'l' else -apart, 0, 0]); on = d > .5; edges = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0])); shift = np.zeros_like(T); weight = np.zeros(len(T))
        turnf = np.zeros(len(T))
        for i, j in zip(edges[::2], edges[1::2]):  # heel, then the ball of the foot: what is on the floor does not move
            if j - i < 6: continue
            flat = down[s][0][i:j] > .5; q = T[i:j]; ball = P[i:j, ba] + (q - P[i:j, fo]); m = flat if flat.sum() > 4 else np.ones(j - i, bool); at = np.median(q[m], 0); atb = np.median(ball[m], 0); atb[1] = p0[ba, 1]; at[1] = p0[fo, 1]
            goal = np.where(flat[:, None], at, atb + (q - ball)); goal[:, 1] = np.maximum(goal[:, 1], p0[fo, 1]); shift[i:j] = goal - q; weight[i:j] = 1
        k = np.arange(len(T)); known = weight > 0
        if known.any(): shift = np.stack([np.interp(k, k[known], shift[known][:, c]) for c in range(3)], 1)
        shift = smooth(shift, 2.0, axis=0); T = T + shift; T[:, 1] = np.maximum(T[:, 1], p0[fo, 1] - .004)
        if turn == 0: goals[s] = (T, th, np.linalg.norm(L[ca]) + np.linalg.norm(L[fo])); continue
        T = goals[s][0]; A = P[:, th]; l1, l2 = np.linalg.norm(L[ca]), np.linalg.norm(L[fo]); v = T - A; D = np.linalg.norm(v, axis=1); Dm = np.minimum(D, (l1 + l2) * .9985); nn = unit(v); al = (l1 ** 2 + Dm ** 2 - l2 ** 2) / (2 * Dm); out = np.sqrt(np.maximum(0, l1 ** 2 - al ** 2))
        fw = np.einsum('fij,j->fi', Q[:, fo] @ B0[fo].T, np.array([0, 0, 1.])); knee0 = P[:, ca] - A; bend = knee0 - (knee0 * nn).sum(1, keepdims=True) * nn; much = np.linalg.norm(bend, axis=1, keepdims=True); bend = unit(bend * ease(much / .05) + (fw - (fw * nn).sum(1, keepdims=True) * nn) * .05 * (1 - ease(much / .05))); knee = A + al[:, None] * nn + out[:, None] * bend; end = A + Dm[:, None] * nn
        Q[:, ca] = turning(P[:, fo] - P[:, ca], end - knee) @ Q[:, ca]; Q[:, th] = turning(knee0, knee - A) @ Q[:, th]; reach = (D - Dm).max(); print(s, 'steps', len(edges) // 2, 'leg too short by at most', round(float(reach) * 1000), 'mm')
    P = place(Q, hips); M = np.tile(np.eye(4), (F, len(names), 1, 1)); k = int(settle * FPS); M[:k] = stand; M[k:, :, :3, :3] = Q; M[k:, :, :3, 3] = P
    u = ease(np.arange(int(start * FPS)) / (start * FPS)); h = len(u); A = B0[None].repeat(h, 0); d = Rot.from_matrix((np.swapaxes(A, -1, -2) @ Q[:h]).reshape(-1, 3, 3)).as_rotvec().reshape(h, -1, 3) * u[:, None, None]; Qs = A @ Rot.from_rotvec(d.reshape(-1, 3)).as_matrix().reshape(A.shape)
    v = np.gradient(hips, axis=0); z = np.cumsum(v[:h, 2] * u); hp = hips[:h].copy(); hp[:, 2] = z - z[0]; hp[:, :2] = p0[I('pelvis'), :2] * (1 - u[:, None]) + hips[:h, :2] * u[:, None]; ps = place(Qs, hp); M[k:k + h, :, :3, :3] = Qs; M[k:k + h, :, :3, 3] = ps; M[k + h:, :, 2, 3] += hp[-1, 2] + v[h, 2] - hips[h, 2]
    M[:, 0, :3, :3] = np.eye(3); M[:, 0, :3, 3] = M[:, I('pelvis'), :3, 3] * [1, 0, 1]; root = M[:, 0, :3, 3].astype(np.float32); bones = np.swapaxes(M, -1, -2).astype(np.float32)
    wh.update(frames=F, settle=settle, start=start, poseAt=int(settle * FPS + F1), turnAt=int(settle * FPS + F2), clip=os.path.basename(clip), arrays=dict(bones=dict(type='float32', shape=list(bones.shape), at=0), root=dict(type='float32', shape=list(root.shape), at=bones.nbytes)))
    open(f'{folder}/walk-{outfit}.bin', 'wb').write(bones.tobytes() + root.tobytes()); words = json.dumps(wh); open(f'{folder}/walk-{outfit}.json', 'w').write(words); return M, names


def parents(names):
    p = []; I = names.index
    for x in names:
        s = x[-1]; stem = x[:-2]
        if x == 'Root': p.append(-1); continue
        q = {'pelvis': 'Root', 'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01'}.get(x) or {'clavicle': 'spine_03', 'upperarm': f'clavicle_{s}', 'lowerarm': f'upperarm_{s}', 'hand': f'lowerarm_{s}', 'thigh': 'pelvis', 'calf': f'thigh_{s}', 'foot': f'calf_{s}', 'ball': f'foot_{s}'}.get(stem)
        if not q: f, k = stem.rsplit('_', 1); q = f'hand_{s}' if k == '01' else f'{f}_{int(k) - 1:02d}_{s}'
        p.append(I(q))
    return p


TAKES = {'left': dict(clip='Female1_B15_WalkTurnAround180.bvh', at=(0., 11.), speed=1.), 'right': dict(clip='Female1_B15_WalkTurnAround180.bvh', at=(0., 11.), speed=1.06, mirror=True)}  # one take each, end to end


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('folder'); a.add_argument('motion', help='the folder with the recordings'); a.add_argument('--outfit', help='one, by id (default all)'); a.add_argument('--take', choices=list(TAKES), help='default: in turns'); a.add_argument('--at', help='seconds, as in 1.5,9')
    for x, d in dict(width=1., arms=.11, gait=1., apart=0.).items(): a.add_argument('--' + x, type=float, default=d)
    a = a.parse_args()
    for i, o in enumerate(json.load(open(f'{a.folder}/show.json'))['outfits']):
        if a.outfit and o['id'] != a.outfit: continue
        t = TAKES[a.take or list(TAKES)[i % len(TAKES)]]; fit(a.folder, o['id'], os.path.join(a.motion, t['clip']), tuple(map(float, a.at.split(','))) if a.at else t['at'], t['speed'], a.width, arms=a.arms, gait=a.gait, apart=a.apart, mirror=t.get('mirror', False))
