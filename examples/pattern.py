#!/usr/bin/env python3
"""Turn a saved sketchbook notebook (.srs) into a sewing pattern at full size: SVG, DXF and a PDF for A4 pages.

    python3 pattern.py flame-outfit.srs --out patterns
    python3 pattern.py flame-outfit.srs --garment "Flame skirt" --seam 1.5 --free 3

It needs only Python, and nothing of the sketchbook: a .srs file is a zip of JSON records, and all it uses is in them.
README.md beside it says what the records hold."""
import argparse, base64, json, math, os, re, zipfile
from html import escape

OURS = 'org.greenman.sketchbook'

# ---- the file ----------------------------------------------------------------------------------------------------

def read(path):
    """Every sketchbook record in the file: {type name: {record id: its fields}}, and the attached pictures by their document id"""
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

# ---- geometry: points are (right, up) in metres --------------------------------------------------------------------

dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
long = lambda l: sum(dist(a, b) for a, b in zip(l, l[1:]))
flat = lambda l: [(p['flat_right'], p['flat_up']) for p in l]
area = lambda l: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(l, l[1:] + l[:1])) / 2

def off(line, q):
    """how far a point is from a line"""
    best = math.inf
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
        best = min(best, dist(q, (a[0] + dx * t, a[1] + dy * t)))
    return best

def middle(line):
    """the point half way along, and the direction there"""
    left = long(line) / 2
    for a, b in zip(line, line[1:]):
        d = dist(a, b)
        if d >= left and d:
            t = left / d
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), ((b[0] - a[0]) / d, (b[1] - a[1]) / d)
        left -= d

def inside(ring, q):
    hit = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > q[1]) != (b[1] > q[1]) and q[0] < a[0] + (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]):
            hit = not hit
    return hit

def roomiest(rings, y0, y1):
    """the middle of the widest place across the cloth, away from its top and foot: there is room for words"""
    best = (0, None)
    for k in range(30, 71, 2):
        y = y0 + (y1 - y0) * k / 100
        xs = sorted(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) for l in rings for a, b in zip(l, l[1:]) if (a[1] > y) != (b[1] > y))
        for a, b in zip(xs[::2], xs[1::2]):
            if b - a > best[0] + 0.002:
                best = (b - a, ((a + b) / 2, y))
    return best[1]

def untangled(ring, most=0.15):
    """In a tight inward curve the moved line crosses itself. Each small loop is taken out where it closes."""
    i = 0
    while i < len(ring):
        a, b, far, n = ring[i], ring[(i + 1) % len(ring)], 0, len(ring)
        for k in range(2, n - 1):
            c, d = ring[(i + k) % n], ring[(i + k + 1) % n]
            far += dist(ring[(i + k - 1) % n], c)
            if far > most:
                break
            ux, uy, vx, vy = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
            turn = ux * vy - uy * vx
            if abs(turn) < 1e-12:
                continue
            t, s = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / turn, ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / turn
            if 0 <= t <= 1 and 0 <= s <= 1:
                gone = {(i + j) % n for j in range(1, k + 1)}
                at = (a[0] + ux * t, a[1] + uy * t)
                ring = [q for j, p in enumerate(ring) if j not in gone for q in ([p, at] if j == i else [p])]
                i = -1  # from the start again
                break
        i += 1
    return ring

def grown(ring, room):
    """A ring that runs counter-clockwise, with `room[i]` metres added outside the side from point i to the next."""
    keep = [i for i in range(len(ring)) if dist(ring[i], ring[(i + 1) % len(ring)]) > 1e-6]
    ring, room, out = [ring[i] for i in keep], [room[i] for i in keep], []
    n = len(ring)
    way = [((ring[(i + 1) % n][0] - ring[i][0]) / dist(ring[i], ring[(i + 1) % n]), (ring[(i + 1) % n][1] - ring[i][1]) / dist(ring[i], ring[(i + 1) % n])) for i in range(n)]
    for i, p in enumerate(ring):
        u, v, a, b = way[i - 1], way[i], room[i - 1], room[i]
        p1, p2 = (p[0] + u[1] * a, p[1] - u[0] * a), (p[0] + v[1] * b, p[1] - v[0] * b)
        turn = u[0] * v[1] - u[1] * v[0]
        if abs(turn) > 0.05:  # where the two moved sides cross
            t = ((p2[0] - p1[0]) * v[1] - (p2[1] - p1[1]) * v[0]) / turn
            q = (p1[0] + u[0] * t, p1[1] + u[1] * t)
            if dist(p, q) <= 2.5 * max(a, b, 1e-9):
                out.append(q)
                continue
        out += [p1] if dist(p1, p2) < 1e-4 else [p1, p2]
    return untangled(out)

# ---- one piece -----------------------------------------------------------------------------------------------------

class Piece:
    """What is drawn of a piece: `cut` lines, `sew` lines, `notch` ticks, the `grain`, and its words."""
    def __init__(self, v, all_, seam, free, rings, part):
        self.key, self.name, self.times, self.v = v['piece'], v['name'] + (f', part {part}' if part else ''), 1, v
        self.id = v['piece'] + (f'-{part}' if part else '')
        edges = [dict(name=e['piece_edge'], line=flat(e['edge_line']), to=e.get('sewn_to', [])) for e in v['cut_edges']]
        sewn = [e for e in edges if e['to']]
        # a dart: two edges of this piece, sewn to each other, that meet at its tip
        tips = [(a, b) for i, a in enumerate(sewn) for b in sewn[i + 1:] if any(t['sewn_piece'] == self.key and t['sewn_edge'] == b['name'] for t in a['to'])
                and min(dist(p, q) for p in (a['line'][0], a['line'][-1]) for q in (b['line'][0], b['line'][-1])) < 0.004]
        legs = [e['line'] for pair in tips for e in pair]
        here = lambda l: min(off(o + o[:1], middle(l)[0]) for o in rings) < 0.004  # an edge of this part, and not of another
        self.cut, self.sew, self.notch = [], [list(l) for l in legs if here(l)], []
        for n, ring in enumerate(rings):
            if (area(ring) < 0) != (n > 0):  # the first goes round counter-clockwise, and a hole in it the other way: what is to spare is on the right of both
                ring = ring[::-1]
            on = [any(off(l, p) < 0.001 for l in legs) for p in ring]  # the cloth of a dart is folded away, not cut out
            ring = [p for i, p in enumerate(ring) if not (on[i] and on[i - 1] and on[(i + 1) % len(ring)])]
            mid = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(ring, ring[1:] + ring[:1])]
            room = [seam if any(off(e['line'], m) < 0.003 for e in sewn) else free for m in mid]
            self.sew.append(ring + ring[:1])
            c = grown(ring, room)
            self.cut.append(c + c[:1])
        # a notch in the middle of a seam, where both pieces have that seam in one stretch
        for e in sewn:
            if e['line'] in legs or not here(e['line']) or sum(x['name'] == e['name'] for x in edges) > 1 or len(e['to']) != 1:
                continue
            t = e['to'][0]
            other = next((p for p in all_ if p['piece'] == t['sewn_piece']), None)
            if other and sum(x['piece_edge'] == t['sewn_edge'] for x in other['cut_edges']) == 1:
                (x, y), (dx, dy) = middle(e['line'])
                k = 1 if min(off(c, (x + dy * seam, y - dx * seam)) for c in self.cut) < min(off(c, (x - dy * seam, y + dx * seam)) for c in self.cut) else -1
                self.notch.append([(x, y), (x + dy * seam * k, y - dx * seam * k)])
        pts = [p for l in self.cut for p in l]
        self.box = (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))
        x0, y0, x1, y1 = self.box
        self.w, self.h, self.rings = x1 - x0, y1 - y0, rings
        self.mid = roomiest(self.sew[-len(rings):], y0, y1) or ((x0 + x1) / 2, (y0 + y1) / 2)
        self.grain = [(self.mid[0], self.mid[1] - 0.05), (self.mid[0], self.mid[1] + 0.05)]

def parts(v):
    """The outlines of a piece that lie apart, each with the holes in it."""
    rings = [flat(o['outline_points']) for o in v['outlines']]
    whole = [r for r in rings if not any(o is not r and inside(o, r[0]) for o in rings)]
    return [[w] + [r for r in rings if r not in whole and inside(w, r[0])] for w in whole]

def pairs(pieces, pictured):
    """A left piece that is its right one turned over is cut from the same paper, unless something is drawn on it that has to be seen."""
    twin = lambda k: re.sub(r'\.r(?=/|-|$)', '.l', k)
    by, gone = {p.id: p for p in pieces}, set()
    for p in pieces:
        q = by.get(twin(p.id))
        if q and q is not p and len(p.cut) == len(q.cut) and not (pictured and (p.v.get('picture') or q.v.get('picture'))):
            turned = [[(p.box[0] + p.box[2] - x, y) for x, y in l] for l in p.cut]
            dx, dy = q.box[0] - p.box[0], q.box[1] - p.box[1]
            if all(off(m, (x - dx, y - dy)) < 0.002 for l, m in zip(q.cut, turned) for x, y in l):
                p.times = 2
                gone.add(q.id)
    return [p for p in pieces if p.id not in gone]

def laid(pieces, wide, gap=0.03):
    """Put them side by side in rows on paper `wide` metres wide. Gives each its corner, and how high the paper is."""
    x = y = gap; tall = 0
    for p in sorted(pieces, key=lambda p: -p.h):
        if x > gap and x + p.w + gap > wide:
            x, y, tall = gap, y + tall + gap, 0
        p.x, p.y = x - p.box[0], y + p.box[3]  # a point (a, b) of the piece lies at (p.x + a, p.y - b), counted down
        x += p.w + gap; tall = max(tall, p.h)
    return max(p.x + p.box[2] for p in pieces) + gap, y + tall + gap

def words(p, title, cloth):
    return [f'{title}: {p.name}', 'Cut 2, one turned over' if p.times == 2 else 'Cut 1', cloth, p.key]

# ---- the formats: all lengths are written in millimetres ------------------------------------------------------------

def svg(pieces, size, title, cloths, note, pictures):
    mm = lambda p, l: ' '.join(f'{(p.x + a) * 1000:.2f},{(p.y - b) * 1000:.2f}' for a, b in l)
    w, h = (v * 1000 for v in size)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.1f}mm" height="{h:.1f}mm" viewBox="0 0 {w:.1f} {h:.1f}">', f'<title>{escape(title)}</title><desc>{escape(note)}</desc>',
           '<style>polyline{fill:none;stroke:#000;stroke-width:.5}.sew{stroke-dasharray:4 2;stroke-width:.3}.grain{stroke-width:.3}text{font:6px sans-serif}</style>']
    for p in pieces:
        out.append(f'<g id="{escape(p.id)}" data-piece="{escape(p.key)}" data-times="{p.times}">')
        d = p.v.get('picture')
        if d and d['piece_picture'] in pictures:
            clip = ' '.join('M' + mm(p, l) + 'Z' for l in p.rings)
            out += [f'<clipPath id="in-{escape(p.id)}"><path clip-rule="evenodd" d="{clip}"/></clipPath>',
                    f'<image clip-path="url(#in-{escape(p.id)})" x="{(p.x + d["flat_right"]) * 1000:.2f}" y="{(p.y - d["flat_up"]) * 1000:.2f}" width="{d["picture_wide"] * 1000:.2f}" height="{d["picture_tall"] * 1000:.2f}" preserveAspectRatio="none" href="data:image/png;base64,{base64.b64encode(pictures[d["piece_picture"]]).decode()}"/>']
        for kind, lines in (('cut', p.cut), ('sew', p.sew), ('notch', p.notch), ('grain', [p.grain])):
            out += [f'<polyline class="{kind}" points="{mm(p, l)}"/>' for l in lines]
        x, y = (p.x + p.mid[0]) * 1000 + 3, (p.y - p.mid[1]) * 1000
        out += [f'<text x="{x:.1f}" y="{y + 8 * i:.1f}">{escape(t)}</text>' for i, t in enumerate(words(p, title, cloths[p.id]))] + ['</g>']
    return '\n'.join(out + ['</svg>'])

def dxf(pieces, size, title, cloths):
    """DXF R12, with the layer numbers clothing software uses: 1 cut, 14 sew, 4 notch, 7 grain, 15 words."""
    out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES']
    at = lambda p, q: ((p.x + q[0]) * 1000, (size[1] - p.y + q[1]) * 1000)
    xy = lambda q: ['10', f'{q[0]:.3f}', '20', f'{q[1]:.3f}', '30', '0.0']
    for p in pieces:
        for layer, lines in (('1', p.cut), ('14', p.sew), ('4', p.notch), ('7', [p.grain])):
            for l in lines:
                shut = len(l) > 2 and dist(l[0], l[-1]) < 1e-9
                out += ['0', 'POLYLINE', '8', layer, '66', '1', *xy((0, 0)), '70', '1' if shut else '0']
                for q in (l[:-1] if shut else l):
                    out += ['0', 'VERTEX', '8', layer, *xy(at(p, q))]
                out += ['0', 'SEQEND', '8', layer]
        x, y = at(p, p.mid)
        for i, t in enumerate(words(p, title, cloths[p.id])):
            out += ['0', 'TEXT', '8', '15', *xy((x + 3, y - 8 * i)), '40', '6.0', '1', t.encode('ascii', 'replace').decode()]
    return '\n'.join(out + ['0', 'ENDSEC', '0', 'EOF', ''])

def pdf(pieces, size, title, cloths):
    """The same sheet over A4 pages, to print at 100 % and tape together. Each page shows 190 by 277 mm inside a frame: trim to the frame and lay frame to frame."""
    PT, W, H, M = 72 / 25.4, 190, 277, 10
    esc = lambda t: t.encode('latin-1', 'replace').decode('latin-1').replace('\\', r'\\').replace('(', r'\(').replace(')', r'\)')
    across, down = math.ceil(size[0] * 1000 / W), math.ceil(size[1] * 1000 / H)
    pages = []
    for r in range(down):
        for c in range(across):
            X = lambda v: (M + v * 1000 - c * W) * PT
            Y = lambda v: (M + H - (v * 1000 - r * H)) * PT
            hit = [p for p in pieces if (p.x + p.box[2]) * 1000 > c * W and (p.x + p.box[0]) * 1000 < (c + 1) * W and (p.y - p.box[1]) * 1000 > r * H and (p.y - p.box[3]) * 1000 < (r + 1) * H]
            if not hit and (r or c):
                continue  # nothing on this page
            s = [f'0.3 w {M * PT:.2f} {M * PT:.2f} {W * PT:.2f} {H * PT:.2f} re S BT /F 8 Tf {M * PT:.2f} {4 * PT:.2f} Td ({esc(title)}: row {r + 1} of {down}, page {c + 1} of {across}. Print at 100 %.) Tj ET',
                 f'q {M * PT:.2f} {M * PT:.2f} {W * PT:.2f} {H * PT:.2f} re W n']
            for p in hit:
                for style, lines in (('1 w [] 0 d', p.cut), ('0.5 w [6 3] 0 d', p.sew), ('1 w [] 0 d', p.notch), ('0.5 w [] 0 d', [p.grain])):
                    for l in lines:
                        s.append(style + ' ' + ' '.join(f'{X(p.x + a):.2f} {Y(p.y - b):.2f} {"l" if i else "m"}' for i, (a, b) in enumerate(l)) + ' S')
                for i, t in enumerate(words(p, title, cloths[p.id])):
                    s.append(f'BT /F 11 Tf {X(p.x + p.mid[0]) + 8:.2f} {Y(p.y - p.mid[1]) - 14 * i:.2f} Td ({esc(t)}) Tj ET')
            s.append('Q')
            pages.append('\n'.join(s))
    square = f'1 w [] 0 d {(M + 5) * PT:.2f} {(M + 5) * PT:.2f} {50 * PT:.2f} {50 * PT:.2f} re S BT /F 9 Tf {(M + 8) * PT:.2f} {(M + 28) * PT:.2f} Td (This square is 5 cm) Tj ET'
    pages.insert(0, f'BT /F 16 Tf {M * PT:.2f} {(M + H - 10) * PT:.2f} Td ({esc(title)}) Tj ET BT /F 10 Tf {M * PT:.2f} {(M + H - 22) * PT:.2f} Td ({len(pages)} pages follow. Trim each to its frame and tape them frame to frame, {across} across and {down} down.) Tj ET ' + square)
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', None, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
    kids = []
    for s in pages:
        objs.append(f'<< /Length {len(s.encode("latin-1"))} >>\nstream\n{s}\nendstream')
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {210 * PT:.2f} {297 * PT:.2f}] /Resources << /Font << /F 3 0 R >> >> /Contents {len(objs)} 0 R >>')
        kids.append(f'{len(objs)} 0 R')
    objs[1] = f'<< /Type /Pages /Kids [{" ".join(kids)}] /Count {len(kids)} >>'
    out, at = b'%PDF-1.4\n', []
    for i, o in enumerate(objs, 1):
        at.append(len(out)); out += f'{i} 0 obj\n{o}\nendobj\n'.encode('latin-1')
    x = len(out)
    return out + (f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n' + ''.join(f'{a:010d} 00000 n \n' for a in at) + f'trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n').encode()

# ---- all together --------------------------------------------------------------------------------------------------

def main():
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('file'); a.add_argument('--garment', help='only this one, by its name'); a.add_argument('--out', default='.')
    a.add_argument('--seam', type=float, default=1, help='cm of cloth to spare at a seam (1)'); a.add_argument('--free', type=float, default=1, help='cm to spare at a free edge: a neck, a hem, a cuff (1)')
    a.add_argument('--plain', action='store_true', help='leave out what is drawn on the cloth')
    a.add_argument('--wide', type=float, default=140, help='how wide the paper or cloth is, in cm (140)')
    x = a.parse_args()
    all_, pictures = read(x.file)
    drawn = {v['picture_of']: v for v in all_.get('piece-picture', {}).values()}
    if not all_.get('cut-piece'):
        raise SystemExit('There are no cut pieces in this file. Save the notebook again with a newer sketchbook.')
    cloth = {p['key']: p['name'] for p in all_.get('library-part', {}).values() if p['shelf'] == 'cloth'}
    os.makedirs(x.out, exist_ok=True)
    found = False
    for g in all_['garment'].values():
        mine = sorted((dict(p, picture=drawn.get(i)) for i, p in all_['cut-piece'].items() if p['cut_from'] == g.get('pattern')), key=lambda p: p['place'])
        if not mine or (x.garment and x.garment != g['name']):
            continue
        found = True
        pieces = pairs([Piece(p, mine, x.seam / 100, x.free / 100, rings, n + 1 if len(l) > 1 else 0) for p in mine for l in [parts(p)] for n, rings in enumerate(l)], not x.plain)
        size = laid(pieces, max(x.wide / 100, max(p.w for p in pieces) + 0.06))
        cloths = {p.id: f"{cloth.get(p.v['cloth'], p.v['cloth'])}, {p.v['colour']}" for p in pieces}
        stem = os.path.join(x.out, re.sub(r'[^\w-]+', '-', g['name']).strip('-').lower() or 'garment')
        note = f'Seams have {x.seam:g} cm to spare and free edges {x.free:g} cm. Whole line: cut. Dashed: sew.'
        with open(stem + '.svg', 'w', encoding='utf-8') as f: f.write(svg(pieces, size, g['name'], cloths, note, {} if x.plain else pictures))
        with open(stem + '.dxf', 'w', encoding='ascii') as f: f.write(dxf(pieces, size, g['name'], cloths))
        with open(stem + '.pdf', 'wb') as f: f.write(pdf(pieces, size, g['name'], cloths))
        print(f"{g['name']}: {len(pieces)} pieces to draw, {sum(p.times for p in pieces)} to cut, on {size[0] * 100:.0f} by {size[1] * 100:.0f} cm")
    if not found:
        raise SystemExit('No garment of that name has a pattern. There are: ' + ', '.join(g['name'] for g in all_['garment'].values()))

if __name__ == '__main__':
    main()
