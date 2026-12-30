"""A quick look at how the cloth hangs, in plain clay. blender -b -P show/blender/preview.py -- <folder> <outfit> <out.png prefix> <frame,frame,...> [angle in degrees] [close]"""
import bpy, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import common as c
a = sys.argv[sys.argv.index('--') + 1:]; folder, outfit, out, frames = a[:4]; angles = [float(x) for x in (a[4] if len(a) > 4 else '25').split(',')]; zoom = a[5] if len(a) > 5 else 'full'
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
O = json.load(open(f'{folder}/show.json'))['outfits']; o = O[int(outfit)] if outfit.isdigit() and len(outfit) < 3 else next(x for x in O if x['id'] == outfit); outfit = o['id']; z = np.load(f'{folder}/{outfit}-cloth.npz'); _, fig = c.load(f'{folder}/figure')
def mat(name, col, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; return m
skin = c.add_mesh('skin', c.up(fig['rest']), fig['triangles']); skin.data.materials.append(mat('s', (.45, .3, .24), .5)); cloth = []
for i, g in enumerate(o['garments']):
    _, A = c.load(f"{folder}/{g['file']}"); ob = c.add_mesh(g['name'], c.up(A['positions']), A['triangles']); ob.data.materials.append(mat('c', [(.12, .2, .5), (.75, .6, .15), (.5, .1, .1)][i % 3])); s = ob.modifiers.new('s', 'SUBSURF'); s.render_levels = s.levels = 1; t = ob.modifiers.new('t', 'SOLIDIFY'); t.thickness = .0015; cloth.append(ob)
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .35
for rot, e in (((.9, 0, .7), 3.5), ((1.2, 0, -2.4), 2.5)): l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = .3; ob = bpy.data.objects.new('l', l); ob.rotation_euler = rot; S.collection.objects.link(ob)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 85
S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; S.cycles.device = 'GPU'; S.cycles.samples = 24; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPTIX'; S.render.use_persistent_data = True
S.render.resolution_x, S.render.resolution_y = (480, 860) if zoom == 'full' else (640, 640)
body = c.skinned(fig, z['bones'])
for f in [int(x) for x in frames.split(',')]:
    skin.data.vertices.foreach_set('co', c.up(body[f]).astype(np.float32).ravel()); skin.data.update()
    for i, ob in enumerate(cloth): ob.data.vertices.foreach_set('co', c.up(z[f'g{i}'][f]).astype(np.float32).ravel()); ob.data.update()
    P = c.up(body[f]); m = (P.min(0) + P.max(0)) / 2; look = {'full': (m[0], m[1], .98), 'top': (m[0], m[1], 1.45), 'waist': (m[0], m[1], 1.1), 'hem': (m[0], m[1], .7)}[zoom]; d = 6.6 if zoom == 'full' else 2.4
    for A in angles:
        r = math.radians(A); cam.location = (look[0] + d * math.sin(r), look[1] - d * math.cos(r), look[2] + .15); import mathutils; cam.rotation_euler = (mathutils.Vector(look) - cam.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f'{out}{f:04d}_{int(A):03d}.png'; bpy.ops.render.render(write_still=True)
