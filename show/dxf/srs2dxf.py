#!/usr/bin/env python3
"""Turn a saved sketchbook notebook (.srs) into pattern DXF files for clothing CAD (the AAMA / ASTM D6673 way of using DXF).

    python3 srs2dxf.py flame-outfit.srs --out patterns
    python3 srs2dxf.py flame-outfit.srs --garment "Bell top" --seam 1.5 --hem 4 --darts open

It needs only Python 3 and nothing of the sketchbook. For every garment it writes
  <garment>.dxf   one BLOCK for each piece, ASCII R12, millimetres
  <garment>.svg   the same sheet to look at, with pictures that lie on a piece shown in place
and says which seams are eased and by how much. README.md beside it says what is on which layer."""
import argparse, base64, json, math, os, re, time, unicodedata, zipfile
from html import escape

OURS = 'org.greenman.sketchbook'
LAYERS = {1: 'cut line, and the words that programs read', 2: 'turn points', 3: 'curve points', 4: 'notches', 7: 'grain line', 8: 'dart legs: sewn, not cut', 13: 'drill holes', 14: 'sew line', 15: 'words for people'}
CUT, TURN, CURVE, NOTCH, GRAIN, INNER, DRILL, SEW, WORDS = 1, 2, 3, 4, 7, 8, 13, 14, 15

# ---- the file: every length in it is in metres, x to the right, y up, grain up ---------------------------------------

def read(path):
    """{type name: {record id: its fields}}, and the attached pictures by their document id"""
    out, pictures = {}, {}
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if name.startswith('records/') and name.endswith('.json'):
                r = json.loads(z.read(name))
                if r.get('typeNamespace') == OURS:
                    out.setdefault(r['typeName'], {})[r['instanceId']] = r['fieldValues']
            elif name.startswith('source-documents/') and name.endswith('.png.meta.json'):
                pictures[json.loads(z.read(name))['documentId']] = z.read(name[:-len('.meta.json')])
    return out, pictures

# ---- geometry ------------------------------------------------------------------------------------------------------

dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
length = lambda l: sum(dist(a, b) for a, b in zip(l, l[1:]))
flat = lambda l: [(p['flat_right'], p['flat_up']) for p in l]
area = lambda r: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) / 2
around = lambda r: list(zip(r, r[1:] + r[:1]))
shut = lambda r: r + r[:1]
mix = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def way(a, b): d = dist(a, b) or 1; return (b[0] - a[0]) / d, (b[1] - a[1]) / d
def bend(ring, i):
    """by how many degrees a ring turns at point i"""
    u, v = way(ring[i - 1], ring[i]), way(ring[i], ring[(i + 1) % len(ring)])
    return math.degrees(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]))

def off(line, q):
    """how far a point is from a line"""
    best = math.inf
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
        best = min(best, dist(q, (a[0] + dx * t, a[1] + dy * t)))
    return best

def meet(p, u, q, v):
    """where the line through p along u meets the line through q along v: how far along u, or None if they run alongside"""
    turn = u[0] * v[1] - u[1] * v[0]
    return None if abs(turn) < 1e-9 else ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / turn

def mirrored(q, a, b):
    """a point turned over the line through a and b"""
    u = way(a, b); w = (q[0] - a[0], q[1] - a[1]); k = 2 * (w[0] * u[0] + w[1] * u[1])
    return a[0] + k * u[0] - w[0], a[1] + k * u[1] - w[1]

def winding(ring, q):
    n = 0
    for a, b in around(ring):
        if (a[1] <= q[1]) != (b[1] <= q[1]):
            side = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
            n += (side > 0) - (side < 0) if (b[1] > a[1]) == (side > 0) else 0
    return n

def untangled(ring):
    """A moved line crosses itself in a tight inward curve or a narrow slit. Keep only what has cloth on its left and none on its right."""
    n, cuts = len(ring), {}
    side = around(ring)
    for i in range(n):
        for j in range(i + 1, n):
            (a, b), (c, d) = side[i], side[j]
            if min(a[0], b[0]) > max(c[0], d[0]) or max(a[0], b[0]) < min(c[0], d[0]) or min(a[1], b[1]) > max(c[1], d[1]) or max(a[1], b[1]) < min(c[1], d[1]):
                continue
            ux, uy, vx, vy = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
            turn = ux * vy - uy * vx
            if abs(turn) < 1e-14:
                continue
            t, s = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / turn, ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / turn
            if -1e-9 <= t <= 1 + 1e-9 and -1e-9 <= s <= 1 + 1e-9 and not (j == i + 1 and t > 1 - 1e-6) and not (i == 0 and j == n - 1 and t < 1e-6):
                at = mix(a, b, t); cuts.setdefault(i, []).append((t, at)); cuts.setdefault(j, []).append((s, at))
    if not cuts:
        return ring
    least = 0 if area(ring) > 0 else -1  # a hole runs the other way round: outside of it is cloth
    left = []
    for i, (a, b) in enumerate(side):
        pts = [a] + [p for _, p in sorted(cuts.get(i, []))] + [b]
        for p, q in zip(pts, pts[1:]):
            if dist(p, q) < 2e-7:
                continue
            m, (ux, uy), e = mix(p, q, .5), way(p, q), min(1e-9, dist(p, q) / 4)
            if winding(ring, (m[0] - uy * e, m[1] + ux * e)) > least >= winding(ring, (m[0] + uy * e, m[1] - ux * e)):
                left.append((p, q))
    loops = []
    while left:
        p, q = left.pop(); loop = [p]
        while dist(q, loop[0]) > 1e-6:
            k = min(range(len(left)), key=lambda k: dist(left[k][0], q), default=None)
            if k is None or dist(left[k][0], q) > 1e-5:
                raise ValueError('a cut line does not close')
            loop.append(q); q = left.pop(k)[1]
        loops.append(loop)
    return max(loops, key=lambda l: abs(area(l)))

def grown(ring, room, turned):
    """The ring moved out, away from the cloth on its left, by `room[i]` between point i and the next. `turned[i]`: that side is folded up as a hem, and this is the way the whole hem runs."""
    keep = [i for i in range(len(ring)) if dist(ring[i], ring[(i + 1) % len(ring)]) > 1e-6]
    ring, room, turned, out, n = [ring[i] for i in keep], [room[i] for i in keep], [turned[i] for i in keep], [], len(keep)
    for i, p in enumerate(ring):
        u, v, a, b = way(ring[i - 1], p), way(p, ring[(i + 1) % n]), room[i - 1], room[i]
        p1, p2, angle = (p[0] + u[1] * a, p[1] - u[0] * a), (p[0] + v[1] * b, p[1] - v[0] * b), bend(ring, i)
        if bool(turned[i - 1]) != bool(turned[i]) and 45 < angle < 135:
            # beside a hem the cut line goes on as the mirror of the side seam, so that the hem fits what it is folded up against
            hem, seam, start = (v, u, p1) if turned[i] else (u, v, p2)
            along = turned[i] or turned[i - 1]; t = meet(start, seam, p, along)
            fold = (start[0] + seam[0] * t, start[1] + seam[1] * t)
            down = mirrored((fold[0] + seam[0], fold[1] + seam[1]), fold, (fold[0] + along[0], fold[1] + along[1]))
            down = (down[0] - fold[0], down[1] - fold[1]); s = meet(fold, down, p2 if turned[i] else p1, hem)
            if s is not None and (s < 0) == bool(turned[i]):
                foot = (fold[0] + down[0] * s, fold[1] + down[1] * s)
                out += [fold, foot] if turned[i] else [foot, fold]
                continue
        if angle < -1:  # an inward corner: over the corner itself, so that the loop this makes is told from the cloth and taken out
            out += [p1, p, p2]
            continue
        t = meet(p1, u, p2, v) if abs(angle) > (.01 if abs(a - b) < 1e-9 else 2) else None
        if t is None:
            out += [p1] if dist(p1, p2) < 2e-4 else [p1, p2]
            continue
        q = (p1[0] + u[0] * t, p1[1] + u[1] * t); far, most = dist(p, q), 2.5 * max(a, b, 1e-9)
        out += [q] if far <= most else [mix(p1, q, most / far), mix(p2, q, most / far)]  # a needle point is cut short
    out = [p for p, q in around(out) if dist(p, q) > 1e-6]
    return untangled(out)

# ---- one piece of cloth ----------------------------------------------------------------------------------------------

def parts(v):
    """The outlines of a piece that lie apart, each with the holes in it. The cloth is on the left of every one."""
    rings = [flat(o['outline_points']) for o in v['outlines']]
    rings = [[p for p, q in around(r) if dist(p, q) > 1e-6] for r in rings]
    inside = lambda o, r: winding(o, r[0]) != 0
    whole = [r for r in rings if sum(o is not r and inside(o, r) for o in rings) % 2 == 0]
    way_ = lambda r, out: r if (area(r) > 0) == out else r[::-1]
    return [[way_(w, True)] + [way_(r, False) for r in rings if r not in whole and inside(w, r)] for w in whole]

class Dart:
    """`legs` runs from one side of the opening over the tip to the other. `cap` is where the cut line peaks between them, so that the folded dart reaches the seam."""
    def __init__(self, legs, tip, before, after):
        self.legs, self.tip = legs, tip
        a, b, t = legs[0], legs[-1], legs[tip]
        self.a, self.b, self.t, self.cap = a, b, t, None
        self.middle = mix(a, b, .5)
        # it is pressed to the middle of the body, or down
        axis = (self.middle[0] - t[0], self.middle[1] - t[1])
        to_a = abs(a[0]) < abs(b[0]) if abs(axis[1]) > abs(axis[0]) else a[1] < b[1]
        for near, far in ((a, before), (b, after)) if to_a else ((b, after), (a, before)):  # if the edge there slopes too much, by the other side
            d = way(near, mirrored(far, t, near)); k = meet(near, d, t, way(t, self.middle))  # the folded cloth lies on the cloth beside it, and is cut as that is
            if k and 0 < k < 2 * dist(a, b):
                p = (near[0] + d[0] * k, near[1] + d[1] * k)
                if dist(p, self.middle) < .6 * dist(a, b) and dist(p, t) > dist(self.middle, t): self.cap = p; break

class Piece:
    def __init__(self, v, rings, part, x):
        self.v, self.key, self.part, self.times = v, v['piece'], part, 1
        self.id = v['piece'] + (f'-{part}' if part else '')
        self.name = v['name'] + (f' part {part}' if part else '')
        self.source = rings
        edges = [dict(name=e['piece_edge'], line=flat(e['edge_line']), to=[(t['sewn_piece'], t['sewn_edge']) for t in e.get('sewn_to', [])]) for e in v['cut_edges']]
        self.cut, self.sew, self.legs, self.drill, self.notches, self.seam_words, self.darts = [], [], [], [], [], [], []
        self.rings = []
        legs = [e for e in edges if any(p == self.key and self.tip(e, f) for p, n in e['to'] for f in edges if f['name'] == n and f is not e)]
        self.edges = [e for e in edges if e not in legs]
        for ring in rings:
            darts = []
            for i, e in enumerate(legs):
                for f in legs[i + 1:]:
                    t = self.tip(e, f)
                    if not t or (self.key, f['name']) not in e['to']: continue
                    ends = [l['line'][0] if dist(l['line'][-1], t) < dist(l['line'][0], t) else l['line'][-1] for l in (e, f)]
                    ia, ib, it = (min(range(len(ring)), key=lambda k: dist(ring[k], q)) for q in (*ends, t))
                    if max(dist(ring[ia], ends[0]), dist(ring[ib], ends[1]), dist(ring[it], t)) > .002: continue
                    n = len(ring)
                    if (it - ia) % n > (ib - ia) % n: ia, ib = ib, ia
                    darts.append((ia, it, ib))
            gone, mouth, n, open_ = set(), {}, len(ring), set()
            for ia, it, ib in darts:
                span = [(ia + k) % n for k in range((ib - ia) % n + 1)]
                d = Dart([ring[k] for k in span], (it - ia) % n, ring[ia - 1], ring[(ib + 1) % n])
                if x.darts == 'open': open_ |= set(span[:-1])
                else: gone |= set(span[1:-1]); mouth[ia] = d
                self.darts.append(d)
            left = [k for k in range(n) if k not in gone]
            r, mouths, slit = [ring[k] for k in left], {i: mouth[k] for i, k in enumerate(left) if k in mouth}, [k in open_ for k in left]
            self.rings.append((r, mouths, slit, *self.kinds(r, mouths)))
        self.x = x

    def cut_out(self):
        """the cut line and all that lies on it, once it is settled what is a hem"""
        x = self.x
        for r, mouths, slit, kind, runs in self.rings:
            along = {}
            for run in runs:
                for i in run['at']: kind[i] = 'hem' if run['hem'] else 'free'; along[i] = way(*run['ends'])
            out, room, hem = [], [], []
            for i, p in enumerate(r):
                w = 0 if slit[i] else dict(sewn=x.seam, hem=x.hem, free=x.free)[kind[i]]
                out.append(p); room.append(w); hem.append(along[i] if kind[i] == 'hem' and w > 0 else None)
                if i in mouths and mouths[i].cap: out.append(mouths[i].cap); room.append(w); hem.append(hem[-1])
            self.sew.append(out); self.cut.append(grown(out, room, hem) if any(room) else out)
        if x.darts == 'fold':
            for d in self.darts:
                self.legs.append(d.legs); u = way(d.t, d.middle); deep = min(.01, dist(d.t, d.middle) / 4)
                self.drill.append((d.t[0] + u[0] * deep, d.t[1] + u[1] * deep))
                for q, leg in ((d.a, d.legs[1]), (d.b, d.legs[-2])):  # the ends of its legs
                    self.notch(q, way(leg, q), x)
        pts = [p for l in self.cut for p in l]
        self.box = [f(p[k] for p in pts) for f, k in ((min, 0), (min, 1), (max, 0), (max, 1))]
        self.w, self.h = self.box[2] - self.box[0], self.box[3] - self.box[1]
        self.place_words()

    @staticmethod
    def tip(e, f):
        """where two edges that are sewn to each other meet, if they do"""
        for p in (e['line'][0], e['line'][-1]):
            for q in (f['line'][0], f['line'][-1]):
                if dist(p, q) < .004: return mix(p, q, .5)

    def kinds(self, ring, mouths):
        """What each side of a ring is, sewn or free, and the free runs. A hem looks down, is long enough to turn up, and is not much curved, least of all inward."""
        n, named = len(ring), []
        for i, (a, b) in enumerate(around(ring)):
            m = mix(a, b, .5); d, e = min(((off(e['line'], m), k) for k, e in enumerate(self.edges)), default=(1, 0))
            named.append(self.edges[e] if d < .003 else None)
        for i in mouths: named[i] = named[i - 1] or named[(i + 1) % n]
        kind = ['sewn' if e and e['to'] else 'free' for e in named]
        label = [e['name'] if e else '' for e in named]
        corner = lambda i: kind[i - 1] == 'sewn' or abs(bend(ring, i)) > 50 or (label[i - 1] != label[i] and 'cuff' in (label[i - 1], label[i]))
        starts = [i for i in range(n) if kind[i] == 'free' and corner(i)] or ([0] if kind[0] == 'free' else [])
        runs = []
        for s in starts:
            run = [s]
            while len(run) < n and kind[(run[-1] + 1) % n] == 'free' and not corner((run[-1] + 1) % n): run.append((run[-1] + 1) % n)
            line = [ring[i] for i in run] + [ring[(run[-1] + 1) % n]]
            long, bends = length(line), [bend(ring, i) for i in run[1:]]
            down = (line[-1][0] - line[0][0]) / (long or 1)  # cloth on the left: what looks down runs to the right
            fits = long > .1 and sum(map(abs, bends)) < 100 and -sum(b for b in bends if b < 0) < 45
            runs.append(dict(at=run, ends=(line[0], line[-1]), down=label[s] == 'cuff' or down > .4, hem=label[s] == 'cuff' or (down > .7 and fits)))
        return kind, runs

    def notch(self, p, out, x, layer=NOTCH):
        """a small cut in the edge of the cloth, over p on the sew line; `out` leads from p out of the cloth"""
        best = None
        for ring in self.cut:
            for a, b in around(ring):
                t, s = meet(p, out, a, way(a, b)), meet(a, way(a, b), p, out)
                if t is not None and -1e-7 <= t < .08 and -1e-7 <= s <= dist(a, b) + 1e-7 and (best is None or t < best): best = t
        if best is None: return False
        self.notches.append(((p[0] + out[0] * best, p[1] + out[1] * best), (-out[0], -out[1]), min(.005, best * .6) if best > .002 else .003, p))
        return True

    def spots(self, y0, y1, wide):
        """the stretches of cloth across the piece at each height, clear of darts"""
        for k in range(2, 99, 2):
            y = y0 + (y1 - y0) * k / 100
            lines = [shut(r) for r in self.sew] + self.legs
            xs = sorted(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) for l in lines for a, b in zip(l, l[1:]) if (a[1] > y) != (b[1] > y))
            for a, b in zip(xs, xs[1:]):
                m = ((a + b) / 2, y)
                if b - a > wide and sum(winding(r, m) for r in self.sew) == 1 and all(winding(l, m) == 0 for l in self.legs): yield b - a, m, a, b

    def place_words(self):
        x0, y0, x1, y1 = self.box
        lines = [shut(r) for r in self.sew] + self.legs; best = (0, None)
        for _, m, a, b in list(self.spots(y0, y1, .012)):  # the grain line lies where there is most cloth above and below
            for q in (m[0], mix((a, 0), (b, 0), .25)[0], 0.0):
                if not a + .004 < q < b - .004: continue
                ys = [a_[1] + (b_[1] - a_[1]) * (q - a_[0]) / (b_[0] - a_[0]) for l in lines for a_, b_ in zip(l, l[1:]) if (a_[0] > q) != (b_[0] > q)]
                top, foot = min((y for y in ys if y > m[1]), default=y1), max((y for y in ys if y < m[1]), default=y0)
                score = (top - foot) * (1.0 if q != m[0] else 1.02)
                if score > best[0]: best = (score, (q, foot, top))
        q, foot, top = best[1] or ((x0 + x1) / 2, y0, y1)
        half = min(.3, (top - foot) * .35); mid = (foot + top) / 2
        self.grain = [(q, mid - half), (q, mid + half)]
        y0 = min(q[1] for l in self.sew for q in l); rows = list(self.spots(y0, y1, 0)); best = (-1, x0, x1, (y0 + y1) / 2)
        for _, m, a, b in rows:  # room for a few lines of words, on one side of the grain line, clear of darts
            for l, r in ((a, min(b, q)), (max(a, q), b)) if a < q < b and foot < m[1] < top else ((a, b),):
                for _, n, c, d in rows:
                    if m[1] - .045 < n[1] < m[1] and c < r and d > l: l, r = max(l, c), min(r, d)
                good = min(r - l, .07) - .1 * abs(m[1] - (y0 + y1) / 2) / (y1 - y0)
                if good > best[0] and m[1] - .045 > y0: best = (good, l, r, m[1])
        _, l, r, y = best; wide = r - l
        self.high = max(.0025, min(.006, wide / 15)); self.words_at = (l + min(.005, wide / 8), y)

# ---- a garment: which edges are sewn to which ------------------------------------------------------------------------

def stretch_at(lines, share):
    """the point that lies at a share of the way along several stretches, and the direction there"""
    left = share * sum(length(l) for l in lines)
    for l in lines:
        for a, b in zip(l, l[1:]):
            d = dist(a, b)
            if d and left <= d + 1e-12: return mix(a, b, left / d), way(a, b)
            left -= d
    return lines[-1][-1], way(lines[-1][-2], lines[-1][-1])

def seams(mine):
    """Every seam once: its two sides, each a list of (piece, edge), and how long each side is"""
    edge = {}
    for v in mine:
        for e in v['cut_edges']:
            k = edge.setdefault((v['piece'], e['piece_edge']), dict(lines=[], to=set()))
            k['lines'].append(flat(e['edge_line'])); k['to'] |= {(t['sewn_piece'], t['sewn_edge']) for t in e.get('sewn_to', [])}
    out, seen = [], set()
    for k in edge:
        if k in seen or not edge[k]['to']: continue
        side, todo = {k: 0}, [k]
        while todo:
            a = todo.pop()
            for b in set(edge[a]['to']) | {q for q in edge if a in edge[q]['to']}:
                if b in edge and b not in side: side[b] = 1 - side[a]; todo.append(b)
        seen |= set(side)
        sides = [sorted(q for q in side if side[q] == s) for s in (0, 1)]
        if sides[1]: out.append(dict(sides=sides, long=[sum(length(l) for q in s for l in edge[q]['lines']) for s in sides], lines=[[l for q in s for l in edge[q]['lines']] for s in sides]))
    for s in out:
        (a, *more), (b, *others) = s['sides']
        s['simple'] = not more and not others
        s['dart'] = s['simple'] and a[0] == b[0] and any(Piece.tip(dict(line=l), dict(line=m)) for l in s['lines'][0] for m in s['lines'][1])
    return sorted(out, key=lambda s: (s['dart'], not s['simple']))

def hems(pieces, all_seams):
    """A hem is as deep on both sides of a seam it runs over, and all along one piece: where a part of it cannot be turned up, none of it is."""
    runs = [(p, run) for p in pieces for *_, l in p.rings for run in l if run['down']]
    near = lambda q, run: min(dist(q, e) for e in run['ends']) < .015  # a named edge may stop a little short of the corner
    links = [(a, b) for i, (p, a) in enumerate(runs) for q, b in runs[i + 1:] if p is q and any(near(e, b) for e in a['ends'])]
    for s in all_seams:
        if s['simple'] and not s['dart']:
            (k, _), (l, _) = s['sides'][0][0], s['sides'][1][0]
            for e, f in ((s['lines'][0][0][0], s['lines'][1][0][0]), (s['lines'][0][-1][-1], s['lines'][1][-1][-1])):
                links += [(a, b) for p, a in runs if p.key == k and near(e, a) for q, b in runs if q.key == l and near(f, b)]
    more = True
    while more:
        more = False
        for a, b in links:
            if a['hem'] != b['hem']: a['hem'] = b['hem'] = False; more = True

def notched(pieces, all_seams, x):
    """The same notches on both sides of a seam. The sketchbook eases one side into the other along the whole seam, so the same share of the way along is nearly the same place on both."""
    for number, s in enumerate((s for s in all_seams if not s['dart']), 1):
        s['number'] = number; s['notches'] = []
        if not s['simple']: continue
        long = min(s['long'])
        shares = [.5] if long < .15 else [.45] if long < .3 else [.3, .65]  # uneven, so that a piece the wrong way up does not match
        back = any('back' in e and 'armhole' in e for side in s['sides'] for _, e in side)  # two at the back of an armhole, one at the front, as everywhere
        breaks = [sum(map(length, l[:k])) / sum(map(length, l)) for l in s['lines'] for k in range(1, len(l)) if dist(l[k - 1][-1], l[k][0]) > .005]  # where a dart parts the seam
        if len(shares) == 1: shares = [max((.45, .7, .25), key=lambda t: min([abs(t - b) * long for b in breaks] + [.03]))]
        if back: shares = [q for t in shares for q in (t, t + .008 / long)]
        for share in shares:
            for side, lines, long_ in zip(s['sides'], s['lines'], s['long']):
                p, u = stretch_at(lines, share)
                on = [q for q in pieces if q.key == side[0][0] and any(off(shut(r), p) < .0015 for r in q.sew)]
                if not on: continue
                q = on[0]; ring = min(q.sew, key=lambda r: off(shut(r), p))
                a, b = min(around(ring), key=lambda e: off(list(e), p)); w = way(a, b); out = (w[1], -w[0])
                if q.notch(p, out, x): s['notches'].append((share, side[0], p))
                if share == shares[0]: q.seam_words.append((str(number), (p[0] - out[0] * .009, p[1] - out[1] * .009)))
    for s in all_seams:  # say where cloth has to be eased in
        d = s['long'][0] - s['long'][1]; s['ease'] = abs(d)
        if s['simple'] and not s['dart'] and abs(d) > .002:
            long, short = s['sides'] if d > 0 else s['sides'][::-1]
            for q in pieces:
                if q.key == long[0][0]: q.v.setdefault('ease', {})[s['number']] = abs(d)

def paired(pieces):
    """A left piece that is its right one turned over: one drawing, cut twice."""
    by, gone = {p.id: p for p in pieces}, set()
    for p in pieces:
        q = by.get(re.sub(r'\.r(?=/|-|$)', '.l', p.id))
        if not q or q is p or len(p.cut) != len(q.cut) or p.v.get('picture') or q.v.get('picture') or any(p.v[k] != q.v[k] for k in ('cloth', 'colour', 'print')): continue
        same = lambda l, m: all(off(shut(m), (p.box[0] + q.box[2] - a, b - p.box[1] + q.box[1])) < .0005 for a, b in l)
        if all(same(l, m) for l, m in zip(p.cut, q.cut)): p.times = 2; gone.add(q.id)
    return [p for p in pieces if p.id not in gone]

def laid(pieces, wide, gap=.03):
    """Side by side in rows, tallest first. A point (a, b) of a piece then lies at (dx + a, dy + b), y up from the foot of the sheet."""
    x, y, tall = gap, gap, 0
    for p in sorted(pieces, key=lambda p: -p.h):
        if x > gap and x + p.w + gap > wide: x, y, tall = gap, y + tall + gap, 0
        p.dx, p.top = x - p.box[0], y
        x += p.w + gap; tall = max(tall, p.h)
    high = y + tall + gap
    for p in pieces: p.dy = high - p.top - p.box[3]
    return max(p.dx + p.box[2] for p in pieces) + gap, high

# ---- DXF -------------------------------------------------------------------------------------------------------------

plain = lambda t: unicodedata.normalize('NFKD', str(t)).encode('ascii', 'replace').decode().replace('\n', ' ')
def turns(ring):
    """Which points are corners. The others lie on a curve."""
    b = [abs(bend(ring, i)) for i in range(len(ring))]
    return [v > 45 or (v > 18 and v > 1.8 * max(b[i - 1], b[(i + 1) % len(b)])) for i, v in enumerate(b)]

class Dxf:
    def __init__(self): self.out = []
    def put(self, *pairs):
        for c, v in pairs: self.out += [str(c), f'{v:.4f}' if isinstance(v, float) else str(v)]
    def at(self, p, q, c=10): return (c, (p.dx + q[0]) * 1000.), (c + 10, (p.dy + q[1]) * 1000.)
    def poly(self, p, layer, line, closed):
        self.put((0, 'POLYLINE'), (8, layer), (66, 1), (10, 0.), (20, 0.), (30, 0.), (70, int(closed)))
        for q in line: self.put((0, 'VERTEX'), (8, layer), *self.at(p, q), (30, 0.))
        self.put((0, 'SEQEND'), (8, layer))
    def point(self, p, layer, q, *more): self.put((0, 'POINT'), (8, layer), *self.at(p, q), *(more or [(30, 0.)]))
    def line(self, p, layer, a, b): self.put((0, 'LINE'), (8, layer), *self.at(p, a), (30, 0.), *self.at(p, b, 11), (31, 0.))
    def text(self, layer, x, y, high, t): self.put((0, 'TEXT'), (8, layer), (10, x * 1000.), (20, y * 1000.), (30, 0.), (40, high * 1000.), (1, plain(t)))

def dxf(pieces, title, cloths, x, stamp):
    d = Dxf(); block, taken = {}, set()
    for p in pieces:  # R12 names: no more than 31 signs, capitals, no spaces
        n = b = re.sub(r'[^A-Z0-9_$-]+', '_', plain(p.id).upper())[:31]; k = 1
        while n in taken: k += 1; n = f'{b[:28]}_{k}'
        block[p.id] = n; taken.add(n)
    every = [q for p in pieces for q in ((p.dx + p.box[0], p.dy + p.box[1]), (p.dx + p.box[2], p.dy + p.box[3]))]
    hi = [max(q[k] for q in every) * 1000. for k in (0, 1)]
    d.put((999, 'Sketchbook pattern. AAMA/ASTM D6673 layers, millimetres'), (0, 'SECTION'), (2, 'HEADER'), (9, '$ACADVER'), (1, 'AC1009'), (9, '$EXTMIN'), (10, 0.), (20, 0.), (30, 0.), (9, '$EXTMAX'), (10, hi[0]), (20, hi[1]), (30, 0.), (9, '$CLAYER'), (8, 1), (0, 'ENDSEC'))
    d.put((0, 'SECTION'), (2, 'TABLES'), (0, 'TABLE'), (2, 'LTYPE'), (70, 1), (0, 'LTYPE'), (2, 'CONTINUOUS'), (70, 0), (3, 'Solid line'), (72, 65), (73, 0), (40, 0.), (0, 'ENDTAB'), (0, 'TABLE'), (2, 'LAYER'), (70, len(LAYERS) + 1))
    for l, colour in zip((0, *LAYERS), (7, 7, 1, 3, 1, 5, 6, 6, 4, 8)): d.put((0, 'LAYER'), (2, l), (70, 0), (62, colour), (6, 'CONTINUOUS'))
    d.put((0, 'ENDTAB'), (0, 'TABLE'), (2, 'STYLE'), (70, 1), (0, 'STYLE'), (2, 'STANDARD'), (70, 0), (40, 0.), (41, 1.), (50, 0.), (71, 0), (42, 2.5), (3, 'txt'), (4, ''), (0, 'ENDTAB'), (0, 'ENDSEC'), (0, 'SECTION'), (2, 'BLOCKS'))
    for p in pieces:
        d.put((0, 'BLOCK'), (8, 1), (2, block[p.id]), (70, 0), (10, 0.), (20, 0.), (30, 0.), (3, block[p.id]))
        same = all(len(a) == len(b) and all(dist(q, r) < 1e-7 for q, r in zip(a, b)) for a, b in zip(p.cut, p.sew))
        for n, (cut, sew) in enumerate(zip(p.cut, p.sew)):
            for layer, ring in ((CUT if not n else 11, cut), (SEW, sew)):
                if layer == SEW and same: continue  # nothing to spare: the cut line is the sew line
                d.poly(p, layer, ring, True)
                for q, corner in zip(ring, turns(ring)): d.point(p, TURN if corner else CURVE, q)
        for l in p.legs: d.poly(p, INNER, l, False)
        for q in p.drill: d.point(p, DRILL, q)
        for q, u, deep, _ in p.notches:
            if x.notch == 'line': d.line(p, NOTCH, q, (q[0] + u[0] * deep, q[1] + u[1] * deep))
            else: d.point(p, NOTCH, q, (30, deep * 1000.), (50, math.degrees(math.atan2(u[1], u[0])) % 360))  # ASTM: how deep in z, and which way it goes
        d.line(p, GRAIN, *p.grain)
        name, colour = cloths[p.id]; ease = p.v.get('ease', {})
        said = [(CUT, f'Piece Name: {p.name}{side(p.id)}'), (CUT, f'Size: {x.size}'), (CUT, f'Quantity: {p.times}'), (CUT, f'Material: {name}'), (CUT, f'Annotation: {title}, {p.id}, {name} {colour}')]
        if p.times == 2: said.append((WORDS, 'Cut 2, one turned over'))
        if p.v['print'] != 'none': said.append((WORDS, f'Print all over: {p.v["print"]}'))
        if p.v.get('picture'): said.append((WORDS, 'A picture lies on this piece: see the SVG'))
        said += [(WORDS, f'Seam {n}: ease in {e * 1000:.0f} mm') for n, e in ease.items()]
        for i, (layer, t) in enumerate(said): d.text(layer, p.dx + p.words_at[0], p.dy + p.words_at[1] - i * 1.4 * p.high, p.high, t)
        for t, q in p.seam_words: d.text(WORDS, p.dx + q[0] - .002, p.dy + q[1] - .002, .004, t)
        d.put((0, 'ENDBLK'), (8, 1))
    d.put((0, 'ENDSEC'), (0, 'SECTION'), (2, 'ENTITIES'))
    for p in pieces: d.put((0, 'INSERT'), (8, 1), (2, block[p.id]), (10, 0.), (20, 0.), (30, 0.))
    for i, t in enumerate((f'Style Name: {title}', 'Author: Fashion sketchbook', f'Creation Date: {stamp[0]}', f'Creation Time: {stamp[1]}', f'Sample Size: {x.size}', 'Units: METRIC')): d.text(CUT, 0, -.01 * (i + 1), .006, t)
    d.put((0, 'ENDSEC'), (0, 'EOF'))
    return '\r\n'.join(d.out) + '\r\n'

side = lambda id_: ' right' if re.search(r'\.r(?=/|-|$)', id_) else ' left' if re.search(r'\.l(?=/|-|$)', id_) else ''

# ---- SVG ---------------------------------------------------------------------------------------------------------------

def svg(pieces, size, title, cloths, pictures):
    w, h = (v * 1000 for v in size)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.1f}mm" height="{h:.1f}mm" viewBox="0 0 {w:.1f} {h:.1f}"><title>{escape(title)}</title>',
           '<style>path{fill:none;stroke:#000;stroke-width:.5}.sew,.leg{stroke-dasharray:4 2;stroke-width:.35}.notch{stroke:#c00;stroke-width:1}.grain{stroke:#06c}.drill{fill:#c00}text{font-family:sans-serif}</style>']
    for p in pieces:
        at = lambda q: (f'{(p.dx + q[0]) * 1000:.2f}', f'{h - (p.dy + q[1]) * 1000:.2f}')
        path = lambda l, z='': 'M' + 'L'.join(' '.join(at(q)) for q in l) + z
        cut = ''.join(path(r, 'Z') for r in p.cut); name, colour = cloths[p.id]
        out.append(f'<g id="{escape(p.id)}">')
        d = p.v.get('picture')
        if d and d['piece_picture'] in pictures:
            x, y = at((d['flat_right'], d['flat_up']))
            out.append(f'<clipPath id="in-{escape(p.id)}"><path d="{"".join(path(r, "Z") for r in p.sew)}"/></clipPath><image clip-path="url(#in-{escape(p.id)})" x="{x}" y="{y}" width="{d["picture_wide"] * 1000:.2f}" height="{d["picture_tall"] * 1000:.2f}" preserveAspectRatio="none" href="data:image/png;base64,{base64.b64encode(pictures[d["piece_picture"]]).decode()}"/>')
        out.append(f'<path class="cut" d="{cut}"/>' + ''.join(f'<path class="sew" d="{path(r, "Z")}"/>' for r in p.sew) + ''.join(f'<path class="leg" d="{path(l)}"/>' for l in p.legs) + f'<path class="grain" d="{path(p.grain)}"/>')
        out += [f'<path class="notch" d="{path([q, (q[0] + u[0] * k, q[1] + u[1] * k)])}"/>' for q, u, k, _ in p.notches]
        out += ['<circle class="drill" cx="{}" cy="{}" r="1.2"/>'.format(*at(q)) for q in p.drill]
        x, y = map(float, at(p.words_at)); f = p.high * 1000
        out += [f'<text x="{x:.1f}" y="{y + 1.4 * f * i:.1f}" font-size="{f:.1f}">{escape(t)}</text>' for i, t in enumerate((p.name + side(p.id), f'Cut {p.times}' + (', one turned over' if p.times == 2 else ''), f'{name}, {colour}', *(f'Seam {n}: ease in {e * 1000:.0f} mm' for n, e in p.v.get('ease', {}).items())))]
        out += ['<text x="{}" y="{}" font-size="5" text-anchor="middle" fill="#666">{}</text>'.format(*at((q[0], q[1] - .002)), t) for t, q in p.seam_words]
        out.append('</g>')
    return '\n'.join(out + ['</svg>'])

# ---- all together --------------------------------------------------------------------------------------------------------

def options(argv=None):
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('file'); a.add_argument('--garment', help='only this one, by its name'); a.add_argument('--out', default='.')
    a.add_argument('--seam', type=float, default=1, help='cm to spare at a seam (1)'); a.add_argument('--hem', type=float, default=3, help='cm to turn up at a hem or cuff (3)'); a.add_argument('--free', type=float, default=1, help='cm at other free edges: neck, opening, waist, and a hem too curved or toothed to turn up (1)')
    a.add_argument('--darts', choices=('fold', 'open'), default='fold', help='fold: legs drawn on layer 8, the cut line runs across, shaped for the fold. open: cut out of the outline, to sew in CLO3D or Marvelous Designer')
    a.add_argument('--notch', choices=('point', 'line'), default='point', help='point: as ASTM writes a slit notch. line: a tick that any drawing program shows')
    a.add_argument('--pairs', action='store_true', help='draw a left and right that mirror each other once, quantity 2'); a.add_argument('--size', default='One'); a.add_argument('--wide', type=float, default=140, help='width of the sheet in cm (140)')
    x = a.parse_args(argv); x.seam /= 100; x.hem /= 100; x.free /= 100; x.wide /= 100
    if min(x.seam, x.hem, x.free) < 0: a.error('cloth to spare cannot be less than nothing')
    return x

def garments(x):
    """Every garment that is cut: (its record, its pieces, its seams, the sheet)"""
    all_, pictures = read(x.file)
    if not all_.get('cut-piece'): raise SystemExit('There are no cut pieces in this file. Save the notebook again with a newer sketchbook.')
    cloth = {p['key']: p['name'] for p in all_.get('library-part', {}).values() if p['shelf'] == 'cloth'}
    drawn = {v['picture_of']: v for v in all_.get('piece-picture', {}).values()}
    for g in all_['garment'].values():
        mine = sorted((dict(p, picture=drawn.get(i)) for i, p in all_['cut-piece'].items() if p['cut_from'] == g.get('pattern')), key=lambda p: p['place'])
        if not mine or (x.garment and x.garment != g['name']): continue
        pieces = [Piece(p, rings, n + 1 if len(l) > 1 else 0, x) for p in mine for l in [parts(p)] for n, rings in enumerate(l)]
        sewn = seams(mine); hems(pieces, sewn)
        for p in pieces: p.cut_out()
        notched(pieces, sewn, x)
        if x.pairs: pieces = paired(pieces)
        size = laid(pieces, max(x.wide, max(p.w for p in pieces) + .06))
        yield g, pieces, sewn, size, {p.id: (cloth.get(p.v['cloth'], p.v['cloth']), p.v['colour']) for p in pieces}, pictures

def main():
    x = options(); os.makedirs(x.out, exist_ok=True); found, used = False, set()
    for g, pieces, sewn, size, cloths, pictures in garments(x):
        found = True; stem = b = re.sub(r'[^\w-]+', '-', g['name']).strip('-').lower() or 'garment'; k = 1
        while stem in used: k += 1; stem = f'{b}-{k}'
        used.add(stem); path = os.path.join(x.out, stem)
        with open(path + '.dxf', 'w', encoding='ascii', newline='') as f: f.write(dxf(pieces, g['name'], cloths, x, time.strftime('%d-%m-%Y %H:%M').split()))
        with open(path + '.svg', 'w', encoding='utf-8') as f: f.write(svg(pieces, size, g['name'], cloths, pictures))
        print(f"{g['name']}: {len(pieces)} pieces, {sum(p.times for p in pieces)} to cut, sheet {size[0] * 100:.0f} by {size[1] * 100:.0f} cm -> {path}.dxf")
        for s in sewn:
            if s['dart'] or s['ease'] <= .002: continue
            a, b = (' + '.join('/'.join(q) for q in side_) for side_ in s['sides'])
            print(f"  seam {s['number']}: {a} {s['long'][0] * 1000:.0f} mm, {b} {s['long'][1] * 1000:.0f} mm: ease {s['ease'] * 1000:.0f} mm")
    if not found: raise SystemExit('No garment of that name has cut pieces.')

if __name__ == '__main__':
    main()
