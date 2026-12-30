"""The clothes: what each piece is made of, printed with, and how it is sewn.

    import fabric
    fabric.dress(ob, head, arrays, data_dir, cache_dir)   # after common.add_mesh, before or after the modifiers are put on
    fabric.finish(ob)                                     # adds the cloth's own thickness (Solidify), after motion and subdivision
    fabric.seams(ob, head, arrays)                        # buttons, if there are any; stitches and hems are already in the shader
    fabric.look_through(scene)                            # once, when the scene has its camera: weave fades out where it is finer than a pixel

Threads lie on the UV map 'grain', in metres, so they are as fine as real ones. Everything raised (threads, seams, stitches, hems, creases) is one height in metres,
which goes into one Bump node. UV map 'page' is the page of the notebook, 'seam', 'edge' and 'sewn' are (metres along, metres away from) the nearest seam, cut edge and
line of stitching, measured on the flat pattern, so they follow the cloth however it moves.
Colours go on in the order of the sketchbook's `stage/ink.ts`: dye, repeating print, sketch, prints put on once, prints that run round, paint.
"""
import hashlib, json, math, os, re, subprocess, sys
import numpy as np

PAGE_W, PAGE_H = 1.5, 2.25
# `tile` is metres across one tile of threads, `n` how many threads that is. Heights in metres. `thick` is for Solidify. `hem` in metres.
CLOTHS = {
    'cotton':  dict(fold=1.15, wave=50., matt=0.7, weave='plain',  n=32, tile=0.0105, high=0.00011, rough=0.9, spec=0.12, sheen=0.03, sheen_rough=0.7, sheen_white=.45, thin=.10, yarn=.10, crease=.0012, slub=.10, thick=.00035, hem=.018, puck=.00030, top=0),
    'chiffon': dict(fold=0.8, wave=70.0, matt=0.4, weave='gauze',  n=32, tile=0.0084, high=0.00008, rough=.62, spec=.35, sheen=.08, sheen_rough=.35, sheen_white=.6,  thin=.35, yarn=.06, crease=.00020, slub=.03, thick=0,      hem=.006, puck=.00025, top=0),
    'denim':   dict(fold=.75, wave=42., matt=0.8, weave='twill3', n=32, tile=0.0150, high=0.00026, rough=0.95, spec=0.12, sheen=0.05, sheen_rough=.6,  sheen_white=.4,  thin=.0,  yarn=.30, crease=0.0009, slub=.22, thick=.0010,  hem=.022, puck=.00060, top=.0018),
    'jersey':  dict(fold=0.6, wave=60.0, matt=0.8, weave='knit',   n=16, tile=0.0128, high=0.00034, rough=0.92, spec=0.12, sheen=0.08, sheen_rough=0.65, sheen_white=.4,  thin=.05, yarn=.10, crease=.00025, slub=.04, thick=.0008,  hem=.020, puck=.00030, top=0),
    'wool':    dict(fold=.40, wave=30., matt=1.0, weave='twill2', n=16, tile=0.0170, high=0.00042, rough=1.0, spec=0.05, sheen=0.09, sheen_rough=0.8, sheen_white=.15, thin=.0,  yarn=.28, crease=0.0009, slub=.34, thick=.0018,  hem=.030, puck=.00035, top=.0055),
    'satin':   dict(fold=.5, wave=45., matt=0.2, weave='satin',  n=40, tile=0.0056, high=0.000016, rough=.43, spec=.45, sheen=.04, sheen_rough=.3, sheen_white=.3,  thin=.04, yarn=.03, crease=.00022, slub=.03, thick=.0004,  hem=.012, puck=.00018, top=0),
}


# ------------------------------------------------------------------ threads: tiles made with numpy
def _soft(a, sy, sx):
    """Gaussian blur of a tile that repeats. Sigmas in pixels, down and across."""
    H, W = a.shape; fy = np.fft.fftfreq(H)[:, None]; fx = np.fft.rfftfreq(W)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * ((fy * sy) ** 2 + (fx * sx) ** 2)), s=a.shape)


def _unit(a):
    return (a - a.mean()) / (a.std() + 1e-9)


def _threads(weave, n, px):
    """(height 0..1, how far the warp is on top 0..1, light and dark of fibres with mean .5, cover 0..1), row 0 at the bottom."""
    rng = np.random.default_rng(7); k = px // n; I, J = np.arange(n)[:, None], np.arange(n)[None]  # I counts the weft (up), J the warp (across)
    y, x = np.mgrid[0:px, 0:px].astype(np.float64)
    along_v, along_u = _unit(_soft(rng.normal(size=(px, px)), k * 1.2, k * .035)), _unit(_soft(rng.normal(size=(px, px)), k * .035, k * 1.2))
    if weave == 'knit':
        h = np.zeros((px, px)); tone = np.full((px, px), .5); wale, course = px / n, px / 20
        wob = _soft(rng.normal(size=(px, px)), k, k); wob = wob / wob.std() * k * .03; u = ((x + wob) / wale) % 1 - .5; v = y / course
        for side in (-1, 1):
            for d in (-1, 0, 1):
                c = np.floor(v) + d; dx, dy = u - side * (.235), v - c - .5  # one leg of a stitch: a slanting drop
                t = dy / 1.0; across = (dx - side * .20 * t) / (.215 * (1 - .25 * t)); r = across ** 2 + (t / .86) ** 2
                z = np.sqrt(np.clip(1 - r, 0, 1)) * (.86 - .22 * t); ply = .5 + .5 * np.sin((across * 1.2 + t * 5 * side) * 2 * np.pi)
                on = z > h; h = np.where(on, z, h); tone = np.where(on, ply, tone)
        fib = _unit(_soft(rng.normal(size=(px, px)), k * .25, k * .03)); h = np.clip(h + .05 * (tone - .5) + .02 * fib, 0, 1)
        shade = .5 + .22 * (h - h.mean()) + .02 * fib; return h, np.ones_like(h), shade - shade.mean() + .5, np.ones_like(h)
    up = {'plain': (I + J) % 2 == 0, 'gauze': (I + J) % 2 == 0, 'twill3': (I + J) % 4 != 0, 'twill2': (I + J) % 4 < 2, 'satin': (J * 5 + I * 1) % 8 != 0}[weave] * 2. - 1
    wide = {'gauze': .31, 'plain': .49, 'satin': .52}.get(weave, .51); j, i = (x // k).astype(int) % n, (y // k).astype(int) % n
    bend = _soft(rng.normal(size=(px, px)), k * 2.5, k * .4); bend *= k * .045 / bend.std(); bend2 = _soft(rng.normal(size=(px, px)), k * .4, k * 2.5); bend2 *= k * .045 / bend2.std()
    big = np.kron(up, np.ones((k, k))); zw = _soft(big, k * .33, .01); zf = -_soft(big, .01, k * .33)  # each thread's own rise and fall, along itself
    fu, fv = (x + bend) / k % 1 - .5, (y + bend2) / k % 1 - .5; j = ((x + bend) // k).astype(int) % n; i = ((y + bend2) // k).astype(int) % n
    # read the rise of the thread at its middle, so that it is the same all across the thread
    zw = zw[y.astype(int), (j * k + k // 2) % px]; zf = zf[(i * k + k // 2) % px, x.astype(int)]
    fat_w, fat_f = 1 + .10 * rng.normal(size=n)[j], 1 + .10 * rng.normal(size=n)[i]
    rw, rf = 1 - (fu / (wide * fat_w)) ** 2, 1 - (fv / (wide * fat_f)) ** 2; pw, pf = np.sqrt(np.clip(rw, 0, 1)), np.sqrt(np.clip(rf, 0, 1))
    hw, hf = np.where(rw > 0, .36 + .26 * zw + .36 * pw, 0), np.where(rf > 0, .36 + .26 * zf + .36 * pf, 0)
    twist = .5 + .5 * np.sin((y / k * 1.6 + fu * 1.2) * 2 * np.pi), .5 + .5 * np.sin((x / k * 1.6 + fv * 1.2) * 2 * np.pi); w = hw > hf
    h = np.maximum(hw, hf) + np.where(w, along_v, along_u) * .018 + np.where(w, *twist) * (0 if weave == 'satin' else .035)
    cover = np.maximum(rw, rf) > 0; tone = np.where(w, rng.normal(size=n)[j], rng.normal(size=n)[i]) * .035
    shade = .30 * (h - h.mean()) + np.where(w, along_v, along_u) * .02 + tone; mask = w.astype(float)
    if weave == 'twill2':  # milled wool: threads felted over with short fibres that lie every way
        fuzz = np.zeros((px, px)); m = 2600; t = np.linspace(0, 1, 90)
        for _ in range(m):
            a, l, b = rng.uniform(0, 2 * np.pi), rng.uniform(1.0, 3.2) * k, rng.normal() * 1.6; X, Y = rng.uniform(0, px, 2); ang = a + b * t; q = np.cumsum(np.stack([np.sin(ang), np.cos(ang)]), 1) * l / 90
            np.maximum.at(fuzz, ((Y + q[0]).astype(int) % px, (X + q[1]).astype(int) % px), rng.uniform(.4, 1))
        fuzz = _soft(fuzz, 1.5, 1.5); fuzz /= np.percentile(fuzz, 99.5); h = .74 * _soft(h, k * .09, k * .09) + .26 * np.clip(fuzz, 0, 1.2) + .03 * _unit(_soft(rng.normal(size=(px, px)), k * .9, k * .9)); shade = 1.3 * _soft(shade, k * .07, k * .07) + .28 * (fuzz - fuzz.mean()); mask = _soft(mask, k * .12, k * .12)
    h = (h - np.percentile(h, .2)) / (np.percentile(h, 99.8) - np.percentile(h, .2)); shade = shade - shade.mean() + .5
    return np.clip(h, 0, 1), np.clip(mask, 0, 1), np.clip(shade, 0, 1), _soft(cover.astype(float), 1, 1).clip(0, 1)


def _weave(cloth, cache):
    """A tile's two pictures: heights (16 bits, or a thread would be a staircase), and (warp, shade, cover)."""
    import bpy
    from PIL import Image
    c = CLOTHS[cloth]; px = 1280 if c['n'] == 40 else 1024; key = hashlib.md5(json.dumps([c['weave'], c['n'], px, 7]).encode()).hexdigest()[:8]
    a, b = (os.path.join(cache, f'weave-{c["weave"]}-{key}-{k}.png') for k in ('height', 'look'))
    if not (os.path.exists(a) and os.path.exists(b)):
        h, m, s, o = _threads(c['weave'], c['n'], px); Image.fromarray((h[::-1] * 65535).astype(np.uint16)).save(a); Image.fromarray((np.stack([m, s, o], -1)[::-1] * 255 + .5).astype(np.uint8), 'RGB').save(b)
    out = []
    for p in (a, b):
        im = bpy.data.images.load(p, check_existing=True); im.colorspace_settings.name = 'Non-Color'; out.append(im)
    return out


# ------------------------------------------------------------------ drawings to pictures
def _bleed(im):
    """Straight alpha with the colour run on under what is clear, so that no edge takes in black."""
    from PIL import Image
    a = np.asarray(im.convert('RGBA'), np.float32) / 255; al = a[..., 3:]; levels = [(a[..., :3] * al, al)]
    while min(levels[-1][1].shape[:2]) > 2 and len(levels) < 9:
        c, w = levels[-1]; H, W = (w.shape[0] + 1) // 2 * 2, (w.shape[1] + 1) // 2 * 2
        c, w = (np.pad(z, ((0, H - z.shape[0]), (0, W - z.shape[1]), (0, 0)), mode='edge') for z in (c, w)); levels.append(tuple((z[0::2, 0::2] + z[1::2, 0::2] + z[0::2, 1::2] + z[1::2, 1::2]) / 4 for z in (c, w)))
    c, w = levels[-1]; low = c / np.maximum(w, 1e-4)
    for c, w in levels[-2::-1]:
        low = low.repeat(2, 0).repeat(2, 1)[:c.shape[0], :c.shape[1]]; low = np.where(w > 1 / 512, c / np.maximum(w, 1e-4), low)
    return Image.fromarray((np.concatenate([low, al], -1).clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA')


def _picture(path, cache, *, crop=False, dots=4096, per_mm=10.0):
    """A drawing or picture as a PNG ready for the shader: (path, box on the page in millimetres or None). `crop`: only the part that has something on it, so that part can be sharp."""
    from PIL import Image
    raw = open(path, 'rb').read(); key = hashlib.md5(raw + f'{crop}{dots}{per_mm}v3'.encode()).hexdigest()[:12]; name = os.path.splitext(os.path.basename(path))[0]
    out, note = os.path.join(cache, f'{name}-{key}.png'), os.path.join(cache, f'{name}-{key}.json')
    if os.path.exists(out) and os.path.exists(note): return out, json.load(open(note))
    box = None; Image.MAX_IMAGE_PIXELS = None
    if path.endswith('.svg'):
        text = raw.decode(); head = re.search(r'<svg[^>]*>', text).group(0); vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', head).group(1).split()]; temp = out + '.tmp'
        def draw(b, w, h):
            open(temp + '.svg', 'w').write(text.replace(head, f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{b[0]} {b[1]} {b[2]} {b[3]}" width="{w}" height="{h}">', 1))
            subprocess.run(['rsvg-convert', '--unlimited', '-w', str(w), '-h', str(h), '-o', temp + '.png', temp + '.svg'], check=True); return Image.open(temp + '.png').convert('RGBA')
        if crop:
            k = 1000 / vb[2]; b = draw(vb, 1000, round(vb[3] * k)).getchannel('A').getbbox()
            if not b: return None, None
            box = [vb[0] + (b[0] - 3) / k, vb[1] + (b[1] - 3) / k, (b[2] - b[0] + 6) / k, (b[3] - b[1] + 6) / k]; s = min(per_mm, 8192 / max(box[2:]), math.sqrt(4.5e7 / (box[2] * box[3])))
            im = draw(box, max(4, round(box[2] * s)), max(4, round(box[3] * s)))
        else: im = draw(vb, dots, round(dots * vb[3] / vb[2]))
        for e in ('.svg', '.png'): os.remove(temp + e)
    else: im = Image.open(path)
    _bleed(im).save(out, compress_level=2); json.dump(box, open(note, 'w')); return out, box


def linear(colour):
    c = np.array([int(colour[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# ------------------------------------------------------------------ a short way to write nodes
class _Nodes:
    def __init__(self, tree): self.t = tree; self.x = 0
    def new(self, kind, **set):
        n = self.t.nodes.new(kind); self.x += 1; n.location = (self.x % 40 * 180, -(self.x // 40) * 300); n.hide = True
        for k, v in set.items(): setattr(n, k, v)
        return n
    def put(self, sock, v):
        if v is None: return
        if hasattr(v, 'is_output') or hasattr(v, 'links'): self.t.links.new(v, sock)
        elif hasattr(sock.default_value, '__len__') and not hasattr(v, '__len__'): sock.default_value = [v] * 3 + [1] * (len(sock.default_value) - 3)
        elif hasattr(v, '__len__'): sock.default_value = list(v)[:3] + [1] * (len(sock.default_value) - 3)
        else: sock.default_value = v
    def m(self, op, a, b=None, c=None, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        for s, v in zip(n.inputs, (a, b, c)): self.put(s, v)
        return n.outputs[0]
    def add(self, *v):
        o = v[0]
        for q in v[1:]: o = self.m('ADD', o, q)
        return o
    def mul(self, *v):
        o = v[0]
        for q in v[1:]: o = self.m('MULTIPLY', o, q)
        return o
    def sub(self, a, b): return self.m('SUBTRACT', a, b)
    def step(self, x, lo, hi, a=0., b=1.):
        """Smooth from `a` below `lo` to `b` above `hi`."""
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        for s, v in zip(n.inputs, (x, lo, hi, a, b)): self.put(s, v)
        return n.outputs[0]
    def hill(self, x, mid, half):
        """1 at `mid`, 0 from `half` away, round on top."""
        q = self.m('DIVIDE', self.sub(x, mid), half); return self.m('SUBTRACT', 1., self.mul(q, q), clamp=True)
    def mix(self, f, a, b, how='MIX'):
        n = self.new('ShaderNodeMix', data_type='RGBA', blend_type=how, clamp_factor=True); i = [s for s in n.inputs if s.enabled]
        for s, v in zip(i, (f, a, b)): self.put(s, v)
        return next(s for s in n.outputs if s.enabled)
    def dim(self, col, k):
        n = self.new('ShaderNodeVectorMath', operation='SCALE'); self.put(n.inputs[0], col); self.put(n.inputs['Scale'], k); return n.outputs[0]
    def gamma(self, col, g): n = self.new('ShaderNodeGamma'); self.put(n.inputs[0], col); n.inputs[1].default_value = g; return n.outputs[0]
    def over(self, under, top, alpha): return self.gamma(self.mix(alpha, self.gamma(under, 1 / 2.2), self.gamma(top, 1 / 2.2)), 2.2)  # as a browser lays one on the other
    def uv(self, name): return self.new('ShaderNodeUVMap', uv_map=name).outputs[0]
    def place(self, vec, scale, shift=(0, 0)):
        n = self.new('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); self.put(n.inputs[0], vec); n.inputs[1].default_value = (*scale, 1); n.inputs[2].default_value = (*shift, 0); return n.outputs[0]
    def split(self, v): n = self.new('ShaderNodeSeparateXYZ'); self.put(n.inputs[0], v); return n.outputs
    def noise(self, vec, scale, detail=2., rough=.5): n = self.new('ShaderNodeTexNoise', noise_dimensions='2D'); self.put(n.inputs['Vector'], vec); self.put(n.inputs['Scale'], scale); n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; return n.outputs[0]
    def image(self, im, vec, *, clip=False, cubic=False): n = self.new('ShaderNodeTexImage', image=im, extension='CLIP' if clip else 'REPEAT', interpolation='Cubic' if cubic else 'Linear'); self.put(n.inputs[0], vec); return n


def _footprint():
    """A node group: millimetres of cloth under one pixel. `look_through` ties it to the camera; before that it takes a 50 mm lens at 1920 wide."""
    import bpy
    g = bpy.data.node_groups.get('Cloth footprint')
    if g: return g
    g = bpy.data.node_groups.new('Cloth footprint', 'ShaderNodeTree'); g.interface.new_socket('mm', in_out='OUTPUT', socket_type='NodeSocketFloat'); n = _Nodes(g); v = n.new('ShaderNodeValue', name='mm per metre'); v.outputs[0].default_value = .375
    geo = n.new('ShaderNodeNewGeometry'); dot = n.new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); g.links.new(geo.outputs['Normal'], dot.inputs[0]); g.links.new(geo.outputs['Incoming'], dot.inputs[1])
    turn = n.m('MAXIMUM', n.m('ABSOLUTE', dot.outputs['Value']), .12); d = n.new('ShaderNodeCameraData').outputs['View Distance']; o = n.new('NodeGroupOutput'); g.links.new(n.m('DIVIDE', n.mul(v.outputs[0], d), turn), o.inputs[0]); return g


def look_through(scene):
    """Tie the size of a pixel on the cloth to whatever camera the scene has at each frame."""
    s = _footprint().nodes['mm per metre'].outputs[0]; s.driver_remove('default_value'); d = s.driver_add('default_value').driver; d.type = 'SCRIPTED'
    for name, path in dict(w='camera.data.sensor_width', f='camera.data.lens', x='render.resolution_x', y='render.resolution_y', p='render.resolution_percentage').items():
        v = d.variables.new(); v.name = name; v.type = 'SINGLE_PROP'; t = v.targets[0]; t.id_type = 'SCENE'; t.id = scene; t.data_path = path
    d.expression = 'w / f / max(x, y) / p * 100000'


# ------------------------------------------------------------------ one material
def material(stuff, *, name, cache_dir, data_dir='.', placed=None, ink=None, rings=None, paint=None, box=None, sewn=False, creased=False, inside=False):
    """`stuff` is a panel's `made`. `placed`, `ink`, `paint` are files (from data_dir), or None; `rings` is [(file, name of its map)]; `box` is the flat panel's (x0, y0, x1, y1), which its paint fills. `inside`: for the inner face of cloth with thickness."""
    import bpy
    os.makedirs(cache_dir, exist_ok=True); cloth = stuff['cloth'] if stuff['cloth'] in CLOTHS else 'cotton'; c = CLOTHS[cloth]; mat = bpy.data.materials.new(name); t = mat.node_tree; t.nodes.clear(); n = _Nodes(t)
    def load(p, how='sRGB'): im = bpy.data.images.load(p, check_existing=True); im.alpha_mode = 'CHANNEL_PACKED'; im.colorspace_settings.name = how; return im
    grain, page = n.uv('grain'), n.uv('page'); fp = n.new('ShaderNodeGroup'); fp.node_tree = _footprint(); mm = fp.outputs[0]; pitch = c['tile'] / c['n'] * 1000
    near = n.step(mm, pitch * .42, pitch * 1.05, 1., 0.)  # 1 where a thread is wider than two pixels and more, 0 where it is finer than one
    behind = 1. if inside else n.new('ShaderNodeNewGeometry').outputs['Backfacing']
    height, looks = _weave(cloth, cache_dir); at = n.place(grain, (1 / c['tile'],) * 2); hi = n.image(height, at, cubic=True).outputs[0]; lk = n.split(n.image(looks, at).outputs[0]); warp, shade, cover = lk[0], lk[1], lk[2]

    # --- colour
    drawn = stuff['colour'] == 'drawing'; dye_lin = np.full(3, .8) if drawn else linear(stuff['colour']); dark = float(1 - min(1, dye_lin.max() / .10))
    lift = np.maximum(dye_lin, 0) + .0025 * dark * (dye_lin / max(dye_lin.max(), 1e-3) * .5 + .5)  # no cloth is blacker than this
    inkpic = load(_picture(os.path.join(data_dir, ink), cache_dir)[0]) if ink else None
    if drawn and inkpic: i = n.image(inkpic, page, clip=True); col = n.over([.8] * 3, i.outputs[0], i.outputs[1])
    else: col = lift.tolist()
    slub = n.noise(n.place(grain, (260., 28.) if cloth != 'wool' else (420., 420.)), 1., 3., .6); cloud = n.noise(grain, 14., 2.)
    if cloth == 'denim':  # indigo warp over a pale weft: together they are the colour that was chosen
        white = np.array([.62, .60, .54]); part = .27; pale = np.minimum(lift * 2.3 + white * .10, .85) if not drawn else white
        deep = np.maximum((lift - part * pale) / (1 - part), lift * .42)
        w = n.mix(behind, warp, n.m('SUBTRACT', 1., warp)); w = n.mix(near, n.mix(behind, 1 - part, part), w)
        col = n.mix(w, pale.tolist(), n.mix(.45, deep.tolist(), col) if drawn else deep.tolist())
        streak = n.noise(n.place(grain, (900., 9.)), 1., 2., .7); worn = n.mul(n.step(streak, .42, .75), .22); col = n.mix(worn, col, pale.tolist())
    elif cloth == 'wool': col = n.mix(n.mul(n.step(slub, .52, .78), .16), col, (lift * .7 + (.045 if dark > .3 else .10)).tolist())  # a few paler fibres carded in
    if stuff.get('print'):
        p = stuff['print']; pic = load(_picture(os.path.join(data_dir, p['file']), cache_dir, dots=4096)[0]); i = n.image(pic, n.place(grain, (1 / p['repeat'],) * 2)); col = n.over(col, i.outputs[0], n.mul(i.outputs[1], n.m('SUBTRACT', 1., n.mul(behind, .55))))
    if inkpic and stuff.get('sketch'): i = n.image(inkpic, page, clip=True); col = n.over(col, i.outputs[0], n.mul(i.outputs[1], float(stuff['sketch'])))
    inked = 0.
    if placed:
        file, b = _picture(os.path.join(data_dir, placed), cache_dir, crop=True)
        if file:
            k = 1000.; i = n.image(load(file), n.place(page, (PAGE_W * k / b[2], PAGE_H * k / b[3]), (-b[0] / b[2], -(PAGE_H * k - b[1] - b[3]) / b[3])), clip=True)
            inked = n.mul(i.outputs[1], n.m('SUBTRACT', 1., n.mul(behind, .72))); col = n.over(col, i.outputs[0], n.mul(inked, n.step(n.add(hi, n.mul(near, -.0)), -.4, .12)))  # the deepest gaps between threads take less dye
    for file, name_ in rings or []:  # prints that run along the cloth all the way round: a picture one repeat wide and two high
        uv = n.new('ShaderNodeAttribute', attribute_name=name_).outputs['Vector']; v = n.split(uv)[1]; i = n.image(load(_picture(os.path.join(data_dir, file), cache_dir, dots=2048)[0]), uv)
        al = n.mul(i.outputs[1], n.m('GREATER_THAN', v, .001), n.m('LESS_THAN', v, .999), n.m('SUBTRACT', 1., n.mul(behind, .72))); col = n.over(col, i.outputs[0], n.mul(al, n.step(hi, -.4, .12))); inked = n.m('MAXIMUM', inked, al)
    if paint and box: i = n.image(load(_picture(os.path.join(data_dir, paint), cache_dir)[0]), n.place(grain, (1 / (box[2] - box[0]), 1 / (box[3] - box[1])), (-box[0] / (box[2] - box[0]), -box[1] / (box[3] - box[1]))), clip=True); col = n.over(col, i.outputs[0], n.mul(i.outputs[1], n.m('SUBTRACT', 1., n.mul(behind, .8))))
    # light and dark of the threads, over the print as much as over the dye
    deepen = {'wool': 2.4, 'denim': 2.2, 'jersey': 2.2, 'satin': 1.4}.get(cloth, 2.2)
    tone = n.add(1., n.mul(n.sub(shade, .5), near, deepen), n.mul(n.sub(slub, .5), c['slub']), n.mul(n.sub(cloud, .5), c['slub'] * .7))

    # --- raised: threads, creases, seams, hems, stitches; all in metres
    se, ed = n.split(n.uv('seam')), n.split(n.uv('edge')); s, sa, e, ea = se[1], se[0], ed[1], ed[0]; hem = n.new('ShaderNodeAttribute', attribute_name='hem').outputs['Fac']
    parts = [n.mul(hi, near, c['high'])]
    parts.append(n.mul(n.sub(n.noise(grain, 55., 3., .55), .5), c['crease']))
    # where the moving cloth is pressed together it folds across the pressure: four ways to be pressed, each with its own folds, that rise and sink where they are
    if creased:
        pr = n.new('ShaderNodeAttribute', attribute_name='pressed'); q = [*n.split(pr.outputs['Vector'])[:3], n.new('ShaderNodeAttribute', attribute_name='pressed2').outputs['Fac']]; g = n.split(grain); r2 = math.sqrt(.5)
        for i, (x, y) in enumerate(((1., 0.), (0., 1.), (r2, r2), (r2, -r2))):
            along, across = n.add(n.mul(g[0], x), n.mul(g[1], y), i * 3.7), n.add(n.mul(g[0], -y), n.mul(g[1], x), i * 1.3); f = n.noise(n.new_xy(along, across, c['wave'], c['wave'] * .22), 1., 2., .45)
            f = n.m('POWER', n.step(f, .28, .74), 1.4); parts.append(n.mul(f, n.m('SQRT', n.step(q[i], .004, .05)), c['fold'] * .15 / c['wave']))
    puck = n.noise(n.new_xy(sa, s, 150., 22.), 1., 1.); parts.append(n.mul(n.sub(puck, .5), n.step(s, 0., .016, 1., 0.), c['puck'] * 2))
    pucke = n.noise(n.new_xy(ea, e, 120., 16.), 1., 1.); parts.append(n.mul(n.sub(pucke, .5), n.step(e, 0., .035, 1., 0.), c['puck'] * 1.6))
    parts.append(n.step(s, 0., .0013, -.0008 if c['thick'] > .0006 else -.0005, 0.)); parts.append(n.step(s, .0065 if cloth == 'satin' else .0085, .0105, c['thick'] * (.12 if cloth == 'satin' else .35) + .00004, 0.))
    fold = n.m('DIVIDE', e, hem); parts.append(n.step(n.sub(e, hem), 0., .0016, c['thick'] * .6 + .00012, 0.)); parts.append(n.step(e, 0., .0014, -.0004, 0.))
    thread = (np.array([.42, .20, .055]) if cloth == 'denim' else lift * 1.35 + .02).tolist(); stitches = []
    def row(along, away, at, long=.0026, wide=.00034):
        cyc = n.m('FRACT', n.m('DIVIDE', along, long)); return n.m('MULTIPLY', n.hill(away, at, wide), n.hill(cyc, .5, .43), clamp=True)
    stitches.append(row(ea, e, n.sub(hem, .0022)))
    if cloth == 'denim': stitches += [row(sa, s, .0018, .0031, .0005), row(sa, s, .0082, .0031, .0005), row(ea, e, n.sub(hem, .0085), .0031, .0005)]
    elif c['top']: stitches.append(row(sa, s, c['top'], .0036, .0004))
    if sewn: ln = n.split(n.uv('sewn')); L = n.new('ShaderNodeAttribute', attribute_name='sewn_long').outputs['Fac']; inl = n.mul(n.m('GREATER_THAN', ln[0], 0.), n.m('LESS_THAN', ln[0], L)); stitches.append(n.mul(row(ln[0], ln[1], 0., .0028, .0005), inl)); parts.append(n.mul(n.hill(ln[1], 0., .0016), inl, -.0004))
    st = stitches[0]
    for q in stitches[1:]: st = n.m('MAXIMUM', st, q)
    parts.append(n.mul(n.m('SQRT', st), .00030)); bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1.; bump.inputs['Distance'].default_value = 1.; n.put(bump.inputs['Height'], n.add(*parts)); normal = bump.outputs[0]
    # dirt and shadow where cloth is folded into itself
    tone = n.mul(tone, n.step(s, 0., .0012, .55, 1.), n.step(e, 0., .0006, .88, 1.)); 
    if cloth == 'denim': wear = n.mul(n.m('MAXIMUM', n.hill(s, .005, .004), n.hill(e, .002, .003)), n.step(puck, .4, .7), .30); col = n.mix(wear, col, pale.tolist())
    col = n.dim(col, tone); col = n.mix(n.step(st, .02, .25), col, thread if cloth == 'denim' else n.mix(.45, n.dim(col, .75), thread))

    # --- how it takes light
    b = n.new('ShaderNodeBsdfPrincipled', name='Cloth'); I = b.inputs; n.put(I['Base Color'], col); n.put(I['Normal'], normal); I['IOR'].default_value = 1.5; I['Diffuse Roughness'].default_value = c['matt']; I['Specular IOR Level'].default_value = c['spec']
    rough = n.add(c['rough'], n.mul(n.sub(cloud, .5), .10), n.m('MULTIPLY', n.m('SUBTRACT', 1., near), .06)); n.put(I['Roughness'], rough)
    pale = n.mix(c['sheen_white'], n.gamma(col, .5), [1, 1, 1]); I['Sheen Weight'].default_value = c['sheen']; I['Sheen Roughness'].default_value = c['sheen_rough']; n.put(I['Sheen Tint'], pale)
    if cloth == 'satin':  # long floats lie one way: a highlight drawn out across them, tinged with the dye
        I['Anisotropic'].default_value = .78; I['Metallic'].default_value = .30; tan = n.new('ShaderNodeTangent', direction_type='UV_MAP', uv_map='grain').outputs[0]; n.put(I['Tangent'], tan); n.put(I['Specular Tint'], n.mix(.6, [1, 1, 1], n.gamma(col, .5)))
        n.put(I['Roughness'], n.add(n.mul(rough, 1.), n.mul(behind, .3)))
    out = b.outputs[0]
    if c['thin']: tr = n.new('ShaderNodeBsdfTranslucent'); n.put(tr.inputs[0], col); n.put(tr.inputs['Normal'], normal); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = c['thin']; t.links.new(out, mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); out = mx.outputs[0]
    if stuff.get('sheer'):  # holes between threads: the notebook's sheerness face on, closing as the cloth turns away; double where it is folded in a hem
        geo = n.new('ShaderNodeNewGeometry'); dot = n.new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); t.links.new(geo.outputs['True Normal'], dot.inputs[0]); t.links.new(geo.outputs['Incoming'], dot.inputs[1]); turn = n.m('MAXIMUM', n.m('ABSOLUTE', dot.outputs['Value']), .1)
        open_ = min(.6, float(stuff['sheer']) * 2.3); far = n.m('POWER', open_, n.m('DIVIDE', 1., turn)); holes = n.mix(near, far, n.mul(n.m('SUBTRACT', 1., cover), 1.25)); holes = n.m('POWER', holes, n.step(n.sub(e, hem), 0., .0005, 2.6, 1.)); holes = n.mul(holes, n.m('SUBTRACT', 1., n.mul(inked, .5)), n.step(s, .001, .004, .35, 1.), n.m('SUBTRACT', 1., st))
        cl = n.new('ShaderNodeBsdfTransparent'); mx = n.new('ShaderNodeMixShader'); n.put(mx.inputs[0], holes); t.links.new(out, mx.inputs[1]); t.links.new(cl.outputs[0], mx.inputs[2]); out = mx.outputs[0]
    o = n.new('ShaderNodeOutputMaterial'); t.links.new(out, o.inputs[0]); mat.diffuse_color = (*dye_lin, 1); return mat


def _new_xy(self, x, y, kx, ky): n = self.new('ShaderNodeCombineXYZ'); self.put(n.inputs[0], self.mul(x, kx)); self.put(n.inputs[1], self.mul(y, ky)); return n.outputs[0]
_Nodes.new_xy = _new_xy


# ------------------------------------------------------------------ where the sewing is
def _chains(T, G, tri, pick, turn=.5):
    """The edges of these triangles that `pick` (T, 3) says are sewn or cut, joined into lines on the flat piece: a list of (points, metres along), broken at corners."""
    t, k = np.nonzero(pick[tri]); t = tri[t]; a, b = G[t, k], G[t, (k + 1) % 3]; ka, kb = ([tuple(q) for q in np.round(p * 1e5).astype(int)] for p in (a, b)); nxt = {}; used = set(); out = []
    for i, q in enumerate(ka): nxt.setdefault(q, []).append(i)
    came = {}
    for i, q in enumerate(kb): came.setdefault(q, []).append(i)
    way = (b - a) / np.maximum(np.linalg.norm(b - a, axis=1, keepdims=True), 1e-9)
    def after(i): return next((j for j in nxt.get(kb[i], []) if j not in used and way[i] @ way[j] > math.cos(turn)), None)
    def before(i): return next((j for j in came.get(ka[i], []) if j not in used and way[i] @ way[j] > math.cos(turn)), None)
    for i in range(len(t)):
        if i in used: continue
        used.add(i); run = [i]
        while (j := after(run[-1])) is not None: used.add(j); run.append(j)
        while (j := before(run[0])) is not None: used.add(j); run.insert(0, j)
        p = np.concatenate([a[run], b[run[-1:]]]); out.append((p, np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]), t[run[len(run) // 2]], T[t[run[0]], k[run[0]]] if 0 else run))
    return out


def _onto(P, line, at, signed=False):
    """Points (N, 2) on to a line of points: (metres along, metres away)."""
    a, d = line[:-1], np.diff(line, axis=0); L2 = np.maximum((d ** 2).sum(1), 1e-12); q = P[:, None] - a[None]; f = (q * d).sum(-1) / L2; g = np.clip(f, 0, 1)
    if signed: g = np.where((np.arange(len(a)) == 0) & (f < 0) | (np.arange(len(a)) == len(a) - 1) & (f > 1), f, g)
    r = q - g[..., None] * d; D = (r ** 2).sum(-1); i = D.argmin(1); o = np.arange(len(P)); L = np.sqrt(L2); away = np.sqrt(D[o, i])
    if signed: away = (d[i, 0] * q[o, i, 1] - d[i, 1] * q[o, i, 0]) / L[i]
    return at[i] + g[o, i] * L[i], away


def sewing(head, A, hem=.018):
    """For every corner of every triangle: (along, away) from the nearest seam, cut edge and line of stitching on the flat pattern; and how deep the hem is there. Metres."""
    T, G, panel, P = A['triangles'].astype(np.int64), A['grain'].astype(np.float64), A['panel'].astype(int), A['positions']; N = len(T); E = np.sort(np.stack([T, np.roll(T, -1, 1)], -1), -1); code = E[..., 0] * (len(P) + 1) + E[..., 1]
    S = np.sort(A['seams'].astype(np.int64), 1); is_seam = np.isin(code, S[:, 0] * (len(P) + 1) + S[:, 1]); u, inv, cnt = np.unique(code, return_inverse=True, return_counts=True); is_free = (cnt[inv].reshape(code.shape) == 1) & ~is_seam
    # how deep each cut edge is turned: a hem that runs round and lies low takes the cloth's own hem, a cuff less, a neck or a slit little
    root = {}
    def find(v):
        while root.setdefault(v, v) != v: root[v] = root[root[v]]; v = root[v]
        return v
    fe = E[is_free]
    for a, b in fe: root[find(a)] = find(b)
    level = np.abs(P[fe[:, 1], 1] - P[fe[:, 0], 1]) / np.maximum(np.linalg.norm(P[fe[:, 1]] - P[fe[:, 0]], axis=1), 1e-9); of = np.array([find(a) for a, _ in fe]); deep = {}
    low = {r: (P[fe[of == r].ravel(), 1].min(), np.linalg.norm(P[fe[of == r][:, 1]] - P[fe[of == r][:, 0]], axis=1).sum(), level[of == r].mean()) for r in set(of)}; lowest = min((v[0] for v in low.values()), default=0)
    for r, (y, long, lv) in low.items(): deep[r] = hem if y < lowest + .06 and lv < .5 else min(hem, .011) if lv < .5 and long < .75 and y < 1.45 else min(hem, .007)
    out = {'seam': np.full((N, 3, 2), .5), 'edge': np.full((N, 3, 2), .5), 'sewn': np.full((N, 3, 2), .5), 'hem': np.full((N, 3), min(hem, .007)), 'sewn_long': np.zeros((N, 3))}; mid = G.mean(1)
    for p in np.unique(panel):
        tri = np.nonzero(panel == p)[0]
        for kind, pick in (('seam', is_seam), ('edge', is_free)):
            lines = _chains(T, G, tri, pick)
            if not lines: continue
            tk, kk = np.nonzero(pick[tri]); first = T[tri[tk], kk]
            D = np.stack([_onto(mid[tri], l[0], l[1])[1] for l in lines]); best = D.argmin(0)
            for i, l in enumerate(lines):
                on = tri[best == i]
                if not len(on): continue
                a, d = _onto(G[on].reshape(-1, 2), l[0], l[1]); out[kind][on] = np.stack([a, d], -1).reshape(-1, 3, 2)
                if kind == 'edge': out['hem'][on] = deep[find(first[l[3][0]])]
    if 'spotV' in A and head.get('lines'):  # what is sewn along a line of its own: each triangle takes the piece of line nearest to it
        V, W = A['spotV'].astype(np.int64), A['spotW']; names = {tuple(sorted(t)): i for i, t in enumerate(T)}; i = head.get('buttons', 0); lines = []
        for m in head['lines']:
            run = []
            for v, w in zip(V[i:i + m], W[i:i + m]):
                t = names.get(tuple(sorted(v)))
                if t is None: continue
                run.append((panel[t], sum(w[k] * G[t, list(T[t]).index(v[k])] for k in range(3))))
            i += m; lines += [(p, np.array([q for z, q in run if z == p])) for p in {z for z, _ in run}]
        lines = [(p, l, np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(l, axis=0), axis=1))])) for p, l in lines if len(l) > 1]
        for p in {p for p, _, _ in lines}:
            tri = np.nonzero(panel == p)[0]; mine = [l for l in lines if l[0] == p]; best = np.stack([_onto(mid[tri], l, at)[1] for _, l, at in mine]).argmin(0)
            for k, (_, l, at) in enumerate(mine):
                on = tri[best == k]; a, d = _onto(G[on].reshape(-1, 2), l, at, signed=True); out['sewn'][on] = np.stack([a, d], -1).reshape(-1, 3, 2); out['sewn_long'][on] = at[-1]
    return out


# ------------------------------------------------------------------ what the show calls
def dress(ob, head, arrays, data_dir, cache_dir):
    """Give a garment its maps and materials. Slots 0..n-1 are its outside, n..2n-1 the same cloths from within (for Solidify's material offset, which `finish` sets)."""
    me = ob.data; T = arrays['triangles']; N = len(T); assert len(me.polygons) == N, 'the mesh is not the pack\'s triangles'
    cloth = head['made']['cloth']; c = CLOTHS.get(cloth, CLOTHS['cotton']); sew = sewing(head, arrays, c['hem']); flat = {'grain': arrays['grain'], 'page': arrays['uv'][T], 'seam': sew['seam'], 'edge': sew['edge']}; sewn = bool(head.get('lines')) and 'spotV' in arrays
    # validate() may have turned a face's corners about, so each corner is found by its vertex
    loop = np.empty(N * 3, np.int32); me.loops.foreach_get('vertex_index', loop); loop = loop.reshape(N, 3); at = np.arange(N)[:, None], (loop[:, :, None] == T.astype(np.int64)[:, None]).argmax(-1); assert (T[at] == loop).all(), 'the faces are not in the pack\'s order'
    if sewn: flat['sewn'] = sew['sewn']
    for k, v in flat.items(): l = me.uv_layers.get(k) or me.uv_layers.new(name=k, do_init=False); l.uv.foreach_set('vector', np.asarray(v, np.float32)[at].ravel())
    for k in ('hem', *(['sewn_long'] if sewn else [])): l = me.attributes.get(k) or me.attributes.new(k, 'FLOAT', 'CORNER'); l.data.foreach_set('value', sew[k].astype(np.float32)[at].ravel())
    rings = [(q['file'], q['uv']) for q in head.get('rings') or [] if q['uv'] in arrays]
    for _, k in rings:  # kept as plain corner values, for a mesh takes eight UV maps and no more; a triangle that is only partly on the ring is off it
        v = np.array(arrays[k], np.float32); v[(v[..., 1] < -8).any(1)] = -9; l = me.attributes.get(k) or me.attributes.new(k, 'FLOAT_VECTOR', 'CORNER'); l.data.foreach_set('vector', np.concatenate([v, np.zeros((N, 3, 1), np.float32)], -1)[at].ravel())
    me.uv_layers.active = me.uv_layers['grain']; front = np.arange(N) < int(arrays['nfront'][0]); placed, ink = head.get('placed') or {}, head.get('ink') or {}; slots, index = {}, np.zeros(N, np.int32); two = placed or ink
    for i, p in enumerate(head['panels']):
        for side in ('front', 'back'):
            on = (arrays['panel'] == i) & (front == (side == 'front'))
            if not on.any(): continue
            key = json.dumps([p['made'], side if two else '', p.get('paint') and p['key']], sort_keys=True)
            if key not in slots: slots[key] = (len(slots), dict(stuff=p['made'], name=f"{head['name']} {p['made']['cloth']} {side if two else ''} {len(slots)}", placed=placed.get(side), ink=ink.get(side), rings=rings, paint=p.get('paint'), box=p.get('box'), sewn=sewn, creased=True))
            index[on] = slots[key][0]
    me.materials.clear()
    for inside in (False, True):
        for _, kw in slots.values(): me.materials.append(material(**{**kw, 'name': kw['name'] + (' inside' if inside else '')}, cache_dir=cache_dir, data_dir=data_dir, inside=inside))
    me.polygons.foreach_set('material_index', index); me.update(); ob['cloth'] = cloth; ob['thickness'] = c['thick']; ob['slots'] = len(slots); _press(ob, arrays, .25 if head.get('kind') in ('skirt', 'trousers') else 1.)


def _press(ob, A, joints):
    """A Geometry Nodes modifier that measures, at every frame, how much the cloth is pressed together against its flat pattern: along the grain, across it and on both slants ('pressed', 'pressed2'). The shader folds it there.
    `joints` adds a little where a point hangs on several bones at once: elbows, armholes, the waist keep creases when they are still."""
    import bpy
    me = ob.data; T, G = A['triangles'].astype(np.int64), A['grain'].astype(np.float64); V = len(me.vertices); a, b = T.ravel(), np.roll(T, -1, 1).ravel(); D = (np.roll(G, -1, 1) - G).reshape(-1, 2); L = np.maximum(np.linalg.norm(D, axis=1), 1e-6); D /= L[:, None]
    ways = np.stack([D[:, 0] ** 4, D[:, 1] ** 4, (D @ [.7071, .7071]) ** 4, (D @ [.7071, -.7071]) ** 4], 1); code = np.minimum(a, b) * V + np.maximum(a, b); u, inv = np.unique(code, return_inverse=True); n = np.bincount(inv); L = np.bincount(inv, L) / n; ways = np.stack([np.bincount(inv, w) / n for w in ways.T], 1)
    ev = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ev); ev = np.sort(ev.reshape(-1, 2).astype(np.int64), 1); at = np.searchsorted(u, ev[:, 0] * V + ev[:, 1]); L, ways = L[at], ways[at]; cnt = np.maximum(np.bincount(ev.ravel(), minlength=V), 1)
    mean = np.stack([np.bincount(ev.ravel(), np.repeat(w, 2), V) / cnt for w in ways.T], 1); ways = ways / np.maximum(.5 * (mean[ev[:, 0]] + mean[ev[:, 1]]), .02)
    w = np.asarray(A['skinWeight'], np.float64) if 'skinWeight' in A else np.zeros((V, 4)); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6); joint = np.clip((1 - (w ** 2).sum(1)) * 2 - .25, 0, 1) * joints * .026 if w.any() else np.zeros(V)
    for k, kind, dom, v in (('rest', 'FLOAT', 'EDGE', L), ('ways', 'FLOAT_VECTOR', 'EDGE', ways[:, :3]), ('ways2', 'FLOAT', 'EDGE', ways[:, 3]), ('joint', 'FLOAT', 'POINT', joint)): (me.attributes.get(k) or me.attributes.new(k, kind, dom)).data.foreach_set('vector' if v.ndim == 2 else 'value', v.astype(np.float32).ravel())
    g = bpy.data.node_groups.get('Cloth pressed')
    if not g:
        g = bpy.data.node_groups.new('Cloth pressed', 'GeometryNodeTree'); g.is_modifier = True; [g.interface.new_socket('Geometry', in_out=w, socket_type='NodeSocketGeometry') for w in ('INPUT', 'OUTPUT')]; q = _Nodes(g); link = g.links.new
        def named(k, kind): z = q.new('GeometryNodeInputNamedAttribute', data_type=kind); z.inputs[0].default_value = k; return next(s for s in z.outputs if s.enabled and s.name == 'Attribute')
        e = q.new('GeometryNodeInputMeshEdgeVertices'); far = q.new('ShaderNodeVectorMath', operation='DISTANCE'); link(e.outputs['Position 1'], far.inputs[0]); link(e.outputs['Position 2'], far.inputs[1]); less = q.m('SUBTRACT', 1., q.m('DIVIDE', far.outputs['Value'], named('rest', 'FLOAT'))); geo = q.new('NodeGroupInput').outputs[0]; j = named('joint', 'FLOAT')
        for k, kind, v in (('pressed', 'FLOAT_VECTOR', q.dim(named('ways', 'FLOAT_VECTOR'), less)), ('pressed2', 'FLOAT', q.mul(named('ways2', 'FLOAT'), less))):
            on = q.new('GeometryNodeFieldOnDomain', domain='EDGE', data_type=kind); link(v, next(s for s in on.inputs if s.enabled)); bl = q.new('GeometryNodeBlurAttribute', data_type=kind); bl.inputs['Iterations'].default_value = 3; link(next(s for s in on.outputs if s.enabled), next(s for s in bl.inputs if s.enabled)); o = next(s for s in bl.outputs if s.enabled)
            if kind == 'FLOAT': o = q.add(o, q.mul(j, .5))
            else: z = q.new('ShaderNodeVectorMath', operation='ADD'); link(o, z.inputs[0]); xy = q.new('ShaderNodeCombineXYZ'); link(q.mul(j, .2), xy.inputs[0]); link(j, xy.inputs[1]); link(q.mul(j, .5), xy.inputs[2]); link(xy.outputs[0], z.inputs[1]); o = z.outputs[0]
            st = q.new('GeometryNodeStoreNamedAttribute', data_type=kind, domain='POINT'); st.inputs['Name'].default_value = k; link(geo, st.inputs['Geometry']); link(o, next(s for s in st.inputs if s.enabled and s.name == 'Value')); geo = st.outputs[0]
        link(geo, q.new('NodeGroupOutput').inputs[0])
    m = ob.modifiers.get('Pressed') or ob.modifiers.new('Pressed', 'NODES'); m.node_group = g


def finish(ob):
    """Thickness, for cloth that has any to be seen. Call after the motion and the subdivision are on. The cloth grows inwards."""
    for m in ob.modifiers:
        if m.type == 'SUBSURF': m.uv_smooth = 'NONE'  # what is measured on the flat cloth must stay as measured
    if not ob.get('thickness'): return None
    m = ob.modifiers.new('Thickness', 'SOLIDIFY'); m.thickness = ob['thickness']; m.offset = -1; m.use_rim = True; m.use_even_offset = False; m.material_offset = ob['slots']; m.material_offset_rim = 0; return m


def seams(ob, head, arrays):
    """What is sewn on: the buttons, as one object that follows the garment's moving mesh. Stitches, seams and hems are in the materials."""
    n = int(head.get('buttons') or 0)
    if not n or 'spotV' not in arrays: return []
    import bpy
    import common
    k = 40; a = np.linspace(0, 2 * np.pi, k, endpoint=False); ring = [(0, .0009), (.0030, .0009), (.0040, .0015), (.0050, .0017), (.0056, .0012), (.0056, .0002), (.0050, -.0004)]
    v = [(r * np.cos(t), r * np.sin(t), z + .0009) for r, z in ring[1:] for t in a]; f = [[i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j] for i in range(len(ring) - 2) for j in range(k)]
    one = common.add_mesh(ob.name + ' button', v, np.array(f)[:, ::-1]); me = one.data; bm_face = list(range(k)); import bmesh; bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.new([bm.verts[i] for i in bm_face]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mat = bpy.data.materials.new(ob.name + ' button'); b = mat.node_tree.nodes['Principled BSDF']; base = np.full(3, .3) if head['made']['colour'] == 'drawing' else linear(head['made']['colour']); b.inputs['Base Color'].default_value = (*(base * .8 + .02), 1); b.inputs['Roughness'].default_value = .28; b.inputs['Coat Weight'].default_value = .4
    holes = bpy.data.materials.new(ob.name + ' button thread'); holes.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*(base * .5 + .005), 1)
    for x in (-1, 1):  # two bars of thread
        r = bmesh.ops.create_cube(bm, size=1.); 
        for q in r['verts']: q.co = (q.co.x * .0028, q.co.y * .0006 + x * .0009, q.co.z * .0006 + .0020)
        for g in {g for q in r['verts'] for g in q.link_faces}: g.material_index = 1
    bm.to_mesh(me); bm.free(); me.materials.append(mat); me.materials.append(holes); one.hide_render = one.hide_viewport = True
    V, W = arrays['spotV'][:n].astype(np.int32), arrays['spotW'][:n]; me = bpy.data.meshes.new(ob.name + ' buttons'); me.vertices.add(n)
    for i in range(3): me.attributes.new(f'v{i}', 'INT', 'POINT').data.foreach_set('value', V[:, i].copy()); me.attributes.new(f'w{i}', 'FLOAT', 'POINT').data.foreach_set('value', W[:, i].astype(np.float32).copy())
    o = bpy.data.objects.new(ob.name + ' buttons', me); (ob.users_collection[0] if ob.users_collection else bpy.context.scene.collection).objects.link(o)
    g = bpy.data.node_groups.new(ob.name + ' buttons', 'GeometryNodeTree'); g.is_modifier = True; [g.interface.new_socket('Geometry', in_out=w, socket_type='NodeSocketGeometry') for w in ('INPUT', 'OUTPUT')]; q = _Nodes(g); L = g.links.new
    gi, go, info, btn = q.new('NodeGroupInput'), q.new('NodeGroupOutput'), q.new('GeometryNodeObjectInfo', transform_space='RELATIVE'), q.new('GeometryNodeObjectInfo', transform_space='ORIGINAL'); info.inputs[0].default_value = ob; btn.inputs[0].default_value = one
    pos = q.new('GeometryNodeInputPosition').outputs[0]; pts = []
    for i in range(3):
        idx = q.new('GeometryNodeInputNamedAttribute', data_type='INT'); idx.inputs[0].default_value = f'v{i}'; s = q.new('GeometryNodeSampleIndex', data_type='FLOAT_VECTOR', domain='POINT'); L(info.outputs['Geometry'], s.inputs['Geometry']); L(pos, next(z for z in s.inputs if z.name == 'Value' and z.enabled)); L(idx.outputs[0], s.inputs['Index']); pts.append(next(z for z in s.outputs if z.enabled))
    vm = lambda op, a, b: (lambda z: (q.put(z.inputs[0], a), q.put(z.inputs[1], b), z.outputs[0])[2])(q.new('ShaderNodeVectorMath', operation=op)); tot = None
    for i in range(3): w = q.new('GeometryNodeInputNamedAttribute', data_type='FLOAT'); w.inputs[0].default_value = f'w{i}'; z = q.dim(pts[i], w.outputs[0]); tot = z if tot is None else vm('ADD', tot, z)
    nor = vm('CROSS_PRODUCT', vm('SUBTRACT', pts[1], pts[0]), vm('SUBTRACT', pts[2], pts[0])); sp = q.new('GeometryNodeSetPosition'); L(gi.outputs[0], sp.inputs[0]); L(tot, sp.inputs['Position']); mp = q.new('GeometryNodeMeshToPoints'); L(sp.outputs[0], mp.inputs[0])
    cap = q.new('FunctionNodeAlignRotationToVector', axis='Z'); L(nor, cap.inputs['Vector']); ins = q.new('GeometryNodeInstanceOnPoints')
    # the way each button faces is worked out on the points it lies on, before they become instances
    L(mp.outputs[0], ins.inputs['Points']); L(btn.outputs['Geometry'], ins.inputs['Instance']); L(cap.outputs[0], ins.inputs['Rotation']); L(ins.outputs[0], go.inputs[0]); o.modifiers.new('Buttons', 'NODES').node_group = g; return [o]


# ------------------------------------------------------------------ a look at it
def _test(a):
    """blender -b --python fabric.py -- <out.png> garment <data dir> <file,file> <view>   |   -- <out.png> swatch <cloth> <#colour> <distance>. Several, with `+` between, share one Blender. A last word like CLOTH=denim changes the cloth of a garment."""
    import bpy
    from mathutils import Vector
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import common
    E = dict(w.split('=', 1) for w in a if '=' in w); out = a[0]; cache = os.path.join(os.path.dirname(out), 'cache'); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.preferences.edit.use_global_undo = False; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'OPTIX'; P.get_devices()
    for d in P.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = 64; sc.cycles.use_denoising = E.get('DENOISE', '1') == '1'; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.view_settings.view_transform = 'AgX'; sc.cycles.transparent_max_bounces = 24
    w = sc.world = bpy.data.worlds.new('w'); w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .52, .55, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .25
    def light(p, to, size, power, col=(1, 1, 1)): l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    light((-2.8, -1.7, 2.3), (0, 0, 1.0), .7, 150, (1, .97, .92)); light((2.6, -1.2, 1.6), (0, 0, 1), 1.4, 40, (.9, .95, 1)); light((1.2, 2.6, 2.4), (0, 0, 1.2), .8, 150)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .01
    def view(p, to, lens, w, h): cam.location = p; cam.rotation_euler = (Vector(to) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; sc.render.resolution_x, sc.render.resolution_y = w, h
    if a[1] == 'garment':
        for f in a[3].split(','):
            head, A = common.load(os.path.join(a[2], f)); cloth = E.get('CLOTH'); pat = E.get('PRINT')
            for z in [head['made'], *(p['made'] for p in head['panels'])]:
                if cloth: z['cloth'] = cloth; z['sheer'] = .2 if cloth == 'chiffon' else 0
                if E.get('COLOUR'): z['colour'] = E['COLOUR']
            if E.get('BUTTONS'): k = np.argsort(np.abs(A['positions'][A['triangles'][:int(A['nfront'][0])]][:, :, 0]).sum(1))[::max(1, len(A['triangles']) // 900)][:7]; A['spotV'] = np.concatenate([A['triangles'][k], A.get('spotV', np.zeros((0, 3), np.uint32))]); A['spotW'] = np.concatenate([np.full((len(k), 3), 1 / 3), A.get('spotW', np.zeros((0, 3)))]); head['buttons'] = len(k)
            ob = common.add_mesh(f, common.up(A['positions']), A['triangles']); dress(ob, head, A, a[2], cache); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; finish(ob); seams(ob, head, A)
        view(*{'full': ((0, -4.2, 1.15), (0, 0, 1.18), 70, 720, 960), 'back': ((0, 4.2, 1.15), (0, 0, 1.18), 70, 720, 960), 'side': ((3.4, -2.4, 1.2), (0, 0, 1.18), 70, 720, 960), 'skirt': ((0, -4.2, 1.0), (0, 0, .97), 105, 760, 960), 'hem': ((-.1, -1.2, .72), (-.03, 0, .70), 85, 960, 720), 'macro': ((-.05, -.62, .66), (-.03, 0, .635), 100, 960, 720), 'cuff': ((.42, -1.2, 1.22), (.31, 0, 1.18), 95, 960, 720), 'neck': ((.1, -1.3, 1.62), (0, 0, 1.55), 75, 960, 720), 'waist': ((.1, -1.3, 1.25), (0, 0, 1.2), 75, 960, 720)}[a[4]])
    else:
        # cloth hanging in folds beside cloth over a ball
        n = 260; u, v = np.meshgrid(np.linspace(-.35, .35, n), np.linspace(-.45, .45, n)); d = np.hypot(u, v * .9); R = .16; ball = np.where(d < R, np.sqrt(np.maximum(R * R - d * d, 0)) - R, 0); ang = np.arctan2(v, u); drop = np.maximum(d - R * .8, 0)
        z = -np.where(d < R * .8, R - np.sqrt(np.maximum(R * R - d * d, 0)), R * .4 + drop * 1.0) ; fold = .035 * np.sin(ang * 7 + np.sin(ang * 3)) * np.clip(drop / .15, 0, 1); rr = np.where(d < R * .8, d, R * .8 + drop * .45 + fold); X = np.stack([rr * np.cos(ang), -(rr * np.sin(ang)), 1.2 + z], -1).reshape(-1, 3); i = np.arange(n * n).reshape(n, n); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]])
        g = np.stack([u, v], -1).reshape(-1, 2); made = dict(cloth=a[2], colour=a[3], sheer=.2 if a[2] == 'chiffon' else 0, shine=a[2] == 'satin', sketch=0, print=None); A = dict(triangles=T, grain=g[T], uv=np.zeros((n * n, 2)) + .01, positions=np.stack([X[:, 0], X[:, 2], -X[:, 1]], -1), panel=np.zeros(len(T), np.uint8), nfront=[len(T)], seams=np.stack([i[:-1, n // 2 + 20], i[1:, n // 2 + 20]], -1)); ob = common.add_mesh('swatch', X, T)
        dress(ob, dict(name=a[2], made=made, panels=[dict(key='x', made=made, box=[-.35, -.45, .35, .45])]), A, '.', cache); ob.modifiers.remove(ob.modifiers['Pressed']); finish(ob); dist = float(a[4]); view(*(((0, -1.6, 1.45), (0, 0, 1.05), 70, 640, 640) if dist > 1 else ((.05, -dist - .15, 1.17), (.02, -.15, 1.04), 85, 640, 640)))
        if a[2] == 'chiffon': s = bpy.data.meshes.new('b'); import bmesh; bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=.13); bm.to_mesh(s); o = bpy.data.objects.new('b', s); o.location = (0, 0, 1.05); sc.collection.objects.link(o)
    look_through(sc); bpy.context.view_layer.update(); print('FOOTPRINT', _footprint().nodes['mm per metre'].outputs[0].default_value); sc.render.filepath = out; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    jobs = [[]]
    for w in sys.argv[sys.argv.index('--') + 1:]: jobs.append([]) if w == '+' else jobs[-1].append(w)
    for j in jobs: _test(j)
