"""A grown woman of ordinary proportions, on the same mesh as the sketchbook's figure (MakeHuman's hm08), so what fits one can be carried to the other.

The sketchbook's figure is a fashion drawing in the round: 2.07 m tall, long in the leg, everything narrowed to four fifths, a thread of a neck.
On paper that reads as elegance; filmed as a person it reads as strange. BODY is what a slim tall woman measures.
"""
import json
import numpy as np

R3 = ('african', 'asian', 'caucasian'); M, K = 'macrodetails/', 'female-young-averagemuscle-'
BODY = {**{f'{M}{r}-female-young': 1 / 3 for r in R3}, f'{M}universal-{K}averageweight': .62, f'{M}universal-{K}minweight': .38, f'{M}proportions/{K}averageweight-idealproportions': .45, f'{M}height/{K}averageweight-maxheight': .24,
        'torso/measure-shoulder-dist-decr': .7, 'arms/@-upperarm-shoulder-muscle-decr': .6, 'torso/torso-vshape-decr': .3}


def shape(targets, lib):
    """Every point of the base mesh with these targets, in metres, y up, feet at 0; and a function giving the place of a bone's end. `lib` is model.py."""
    pos, _, f, _, g = lib._obj(open(lib.DATA + '3dobjs/base.obj')); lib._targets(targets, pos); P = (pos - [0, pos[:lib.N, 1].min(), 0]) * .1; cubes = {}
    for q, n in zip(f, g):
        if n.startswith('joint-'): cubes.setdefault(n, set()).update(q)
    rig = json.load(open(lib.DATA + 'rigs/standard/rig.game_engine.json'))
    def joint(bone, end='head', X=None):
        e = rig[bone][end]; s = e['strategy']; ids = sorted(cubes[e['cube_name']]) if s == 'CUBE' else [e['vertex_index']] if s == 'VERTEX' else e['vertex_indices']; return (P if X is None else X)[ids].mean(0)
    return P, joint
