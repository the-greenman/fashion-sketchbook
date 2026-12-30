"""Shared by everything in the show. Runs in Blender's Python and in plain Python (bpy is only asked for where it is needed).

The sketchbook's world is metres with y up, the figure facing +z. Blender's is z up, the figure facing -y. `up()` turns one into the other.
"""
import json, os, struct
import numpy as np

TYPES = {'float32': np.float32, 'uint32': np.uint32, 'uint16': np.uint16, 'uint8': np.uint8}
Z_UP = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], np.float64)


def load(path):
    """One pack written by export.ts: (its words as a dict, its arrays as a dict of numpy arrays)."""
    path = os.path.splitext(path)[0]
    head = json.load(open(path + '.json')); raw = np.fromfile(path + '.bin', np.uint8)
    out = {}
    for k, a in head.pop('arrays').items():
        n = int(np.prod(a['shape'])) * np.dtype(TYPES[a['type']]).itemsize
        out[k] = raw[a['at']:a['at'] + n].view(TYPES[a['type']]).reshape([int(s) for s in a['shape']])
    return head, out


def up(p):
    """Points (..., 3) from the sketchbook's world to Blender's."""
    p = np.asarray(p); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def mats(m):
    """Matrices as three.js writes them (column-major, y up) to row-major ones for Blender's world: p_world = M @ p, for p in the bone's own frame."""
    return Z_UP @ np.swapaxes(np.asarray(m, np.float64).reshape(*np.shape(m)[:-2], 4, 4), -1, -2)


def skinned(fig, bones):
    """The figure's skin for frames of bones (F, B, 4, 4) as exported: (F, 13380, 3) in the sketchbook's world."""
    M = np.swapaxes(bones, -1, -2) @ np.swapaxes(fig['bind'], -1, -2)[None]  # row-major, y up
    P = np.concatenate([fig['rest'], np.ones((len(fig['rest']), 1), np.float32)], 1)
    out = np.zeros((len(M), len(P), 3), np.float32)
    for k in range(4):
        out += fig['skinWeight'][None, :, k, None] * np.einsum('fvij,vj->fvi', M[:, fig['skinIndex'][:, k], :3], P, optimize=True)
    return out


def write_pc2(path, frames, start=0.0, rate=1.0):
    """Points of every frame (F, N, 3), already in Blender's world, as a file for the Mesh Cache modifier."""
    frames = np.asarray(frames, np.float32); F, N, _ = frames.shape
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, N, start, rate, F)); frames.tofile(f)


def add_mesh(name, verts, faces, collection=None):
    """A Blender object from arrays. Faces are (T, 3) or (Q, 4)."""
    import bpy
    me = bpy.data.meshes.new(name); faces = np.asarray(faces); n = faces.shape[1]
    me.vertices.add(len(verts)); me.vertices.foreach_set('co', np.asarray(verts, np.float32).ravel())
    me.loops.add(faces.size); me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
    me.polygons.add(len(faces)); me.polygons.foreach_set('loop_start', np.arange(0, faces.size, n, dtype=np.int32))
    me.update(calc_edges=True); me.validate(); me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    ob = bpy.data.objects.new(name, me); (collection or bpy.context.scene.collection).objects.link(ob); return ob


def play_cache(ob, path, frame_start=1, index=0):
    """Move an object's points by a .pc2 file: its first frame is shown at `frame_start`. Goes before the other modifiers."""
    m = ob.modifiers.new('Motion', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = path; m.frame_start = frame_start
    m.interpolation = 'LINEAR'; m.time_mode = 'FRAME'; m.play_mode = 'SCENE'; m.deform_mode = 'OVERWRITE'
    ob.modifiers.move(len(ob.modifiers) - 1, index); return m
