#!/usr/bin/env python3
"""Check what srs2dxf.py makes of a notebook, by reading the DXF back with another program's reader. Needs ezdxf and shapely; matplotlib for --png.

    uv run --with ezdxf --with shapely --with matplotlib check.py notebook.srs [--darts open] [--png folder]

Everything is measured in the DXF file, against the outlines and edges in the notebook. It ends with 1 if a check fails."""
import io, os, re, sys, time
import ezdxf
from shapely.geometry import LineString, Point, Polygon
import srs2dxf as M

argv = sys.argv[1:]; png = argv.pop(argv.index('--png') + 1) if '--png' in argv else None
if png: argv.remove('--png'); os.makedirs(png, exist_ok=True)
x = M.options(argv); bad = 0
def say(ok, what):
    global bad
    bad += not ok; print('  ok   ' if ok else '  FAIL ', what)

for g, pieces, seams, size, cloths, pictures in M.garments(x):
    text = M.dxf(pieces, g['name'], cloths, x, time.strftime('%d-%m-%Y %H:%M').split()); print(g['name'])
    doc = ezdxf.read(io.StringIO(text.replace('\r\n', '\n'))); audit = doc.audit()
    say(doc.dxfversion == 'AC1009' and text.isascii() and not audit.errors and not audit.fixes, f'R12, ASCII, ezdxf audit: {len(audit.errors)} errors, {len(audit.fixes)} fixes')
    inserts = [e.dxf.name for e in doc.modelspace().query('INSERT')]; blocks = {b.name: b for b in doc.blocks if not b.name.startswith('*')}
    say(sorted(inserts) == sorted(blocks) and len(blocks) == len(pieces), f'{len(blocks)} blocks, each put in once, for {len(pieces)} pieces')
    in_file = {}; rings_ = lambda b, l: [Polygon([(v.dxf.location.x, v.dxf.location.y) for v in e.vertices]) for e in b.query(f'POLYLINE[layer=="{l}"]')]
    worst = width = 0; whole = tight = fits = off_cut = points = words = True; count = notches = 0; least = most = None
    for p, name in zip(pieces, inserts):
        b = blocks[name]; move = lambda q: ((p.dx + q[0]) * 1000, (p.dy + q[1]) * 1000)
        cut, sew = rings_(b, 1), rings_(b, 14) or rings_(b, 1); legs = [LineString([(v.dxf.location.x, v.dxf.location.y) for v in e.vertices]) for e in b.query('POLYLINE[layer=="8"]')]
        in_file[p.id] = (cut, sew, b); holes = rings_(b, 11)
        whole &= len(cut) == 1 and all(e.is_closed for l in (1, 11, 14) for e in b.query(f'POLYLINE[layer=="{l}"]')) and all(r.is_valid for r in cut + sew + holes)
        lines = [r.exterior for r in sew] + legs
        for ring in p.source:
            for q in ring: worst = max(worst, min(l.distance(Point(move(q))) for l in lines)); count += 1
        a = [move(q) for r in p.source for q in r]; w = lambda k: max(q[k] for q in a) - min(q[k] for q in a)
        if x.darts == 'open': bx = sew[0].bounds; width = max(width, abs(bx[2] - bx[0] - w(0)), abs(bx[3] - bx[1] - w(1)))
        tight &= cut[0].buffer(.01).contains(sew[0])
        gaps = [cut[0].exterior.distance(Point(q)) for q in sew[0].exterior.coords]; least = min([*gaps, least if least is not None else 9e9])
        for e in b.query('POINT[layer=="4"]'):
            q = e.dxf.location; notches += 1; off_cut &= cut[0].exterior.distance(Point(q.x, q.y)) < .01 and q.z > 0
        points &= all(min(l.distance(Point(e.dxf.location.x, e.dxf.location.y)) for l in [r.exterior for r in cut + sew + holes]) < .001 for e in b.query('POINT') if e.dxf.layer in '23')
        said = [e.dxf.text for e in b.query('TEXT[layer=="1"]')]; words &= all(any(t.startswith(k) for t in said) for k in ('Piece Name:', 'Size:', 'Quantity:'))
        (l,) = b.query('LINE[layer=="7"]'); fits &= abs(l.dxf.start.x - l.dxf.end.x) < .001 and sew[0].contains(LineString([l.dxf.start.vec2, l.dxf.end.vec2]))
    say(whole, 'every outline is closed and does not cross itself, one cut line to a piece')
    say(worst < .1, f'{count} points of the notebook lie on the sew line or a dart leg: furthest {worst:.4f} mm')
    if x.darts == 'open': say(width < .1, f'width and height of each piece as in the notebook: worst {width:.4f} mm')
    say(tight and least >= min(x.seam, x.hem, x.free) * 1000 - .05 or x.darts == 'open', f'the sew line lies inside the cut line, and is nowhere nearer than {least:.2f} mm' + (' (0 along open darts)' if x.darts == 'open' else ''))
    say(points, 'turn and curve points lie on the lines'); say(off_cut, f'{notches} notches, all on the cut line'); say(words, 'every piece says its name, size and quantity'); say(fits, 'grain lines are upright and inside the sew line')
    if x.pairs: continue
    # both sides of a seam, measured in the file: how far along its edge does each notch sit
    apart = eased = own = 0; pairs = missing = 0; by = {}
    for p in pieces: by.setdefault(p.key, []).append(p)
    for s in seams:
        if s['dart']: say(s['ease'] < .0001, f"dart {s['sides'][0][0][1]} on {s['sides'][0][0][0]}: legs differ by {s['ease'] * 1000:.3f} mm"); continue
        if not s['simple']: print(f"       seam {s['number']} joins {len(s['sides'][0])} and {len(s['sides'][1])} edges, {s['long'][0] * 1000:.1f} and {s['long'][1] * 1000:.1f} mm: no notches"); continue
        pairs += 1; long = []
        for side, lines in zip(s['sides'], s['lines']):
            far = 0
            for l in lines:  # the edge as it runs in the file, and as it runs on the outline in the notebook
                p = next(p for p in by[side[0][0]] if any(M.off(M.shut(r), M.mix(l[0], l[1], .5)) < .003 for r in p.sew)); true = M.length(l) * 1000; got = []
                for rings, k, dx, dy in (([r.exterior for r in in_file[p.id][1]], 1, p.dx, p.dy), ([Polygon(r).exterior for r in p.source], 1000, 0, 0)):
                    ends = [Point(*((q[0] + dx) * 1000 / k, (q[1] + dy) * 1000 / k)) for q in (l[0], l[-1])]; ring = min(rings, key=lambda r: r.distance(ends[0])); d = abs(ring.project(ends[0]) - ring.project(ends[1]))
                    got.append(k * min((d, ring.length - d), key=lambda v: abs(v * k - true)))
                far += got[0]; apart = max(apart, abs(got[0] - got[1])); own = max(own, abs(got[1] - true))
            long.append(far)
        said = any(f"Seam {s['number']}:" in e.dxf.text for *_, b in in_file.values() for e in b.query('TEXT[layer=="15"]')); d = s['ease'] * 1000
        eased = max(eased, d); missing += d > 2 and not said
        ends = {}
        for t, k, _ in s['notches']: ends.setdefault(t, []).append(k)
        missing += not ends or any(len(v) != 2 for v in ends.values())
    say(not missing, f'{pairs} plain seams: every notch is on both sides, and every difference over 2 mm (most {eased:.1f} mm) is said on the longer piece'); say(apart < .1, f'edges are as long in the file as on the outline in the notebook: worst {apart:.4f} mm (the notebook itself says up to {own:.2f} mm otherwise)')
    if png:
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
        from ezdxf.addons.drawing import Frontend, RenderContext; from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
        fig = plt.figure(figsize=(14, 14 * size[1] / size[0])); ax = fig.add_axes((0, 0, 1, 1)); Frontend(RenderContext(doc), MatplotlibBackend(ax)).draw_layout(doc.modelspace())
        for e in (e for b in blocks.values() for e in b.query('POINT[layer=="4"]')): ax.plot(e.dxf.location.x, e.dxf.location.y, 'r.', ms=5)
        fig.savefig(os.path.join(png, re.sub(r'\W+', '-', g['name']).lower() + '.png'), dpi=100); plt.close(fig)
print('all checks passed' if not bad else f'{bad} checks failed'); sys.exit(bool(bad))
