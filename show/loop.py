"""Makes the sketchbook's own walk from the one walk.py fitted: down, round and back, closed so that it goes on for ever.

    python show/loop.py <folder> <out.json>        then: node scripts/add-walk.ts <out.json>

Run export and walk.py first, and leave out size.py: the walk must fit the sketchbook's figure, not the film's.
The take ends as it began, walking straight on, but the other way about. So the end is joined to the start, turned half round, at the two moments
most alike. That is the only join, and it is in a stride; the turn is left as it was walked.
`travel` is where she is on the floor and which way she faces. It is kept apart from the bones, so the app can carry her along by exactly what her feet do.
"""
import json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d as smooth
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender'))
from common import load
from walk import parents
OUT = 30  # the recording has no more than this
ease = lambda u: u * u * (3 - 2 * u)


def main(folder, out):
    o = json.load(open(f'{folder}/show.json'))['outfits'][0]['id']; h, A = load(f'{folder}/walk-{o}'); names, fps = h['names'], h['fps']; par = parents(names)
    M = np.swapaxes(A['bones'], -1, -2).astype(float); first = int((h['settle'] + h['start']) * fps); M = M[first:]; R, P = M[..., :3, :3], M[..., :3, 3]; F = len(M); pel = names.index('pelvis'); feet = [names.index(x) for x in ('foot_l', 'foot_r', 'ball_l', 'ball_r')]
    # the way she faces, without the swing of the hips; and where she is, without their sway
    q = R[:, pel] @ R[0, pel].T; yaw = smooth(np.unwrap(np.arctan2(q[:, 0, 2], q[:, 2, 2])), .3 * fps, mode='nearest'); at = P[:, pel] * [1, 0, 1]; at[:, 0] = smooth(at[:, 0], .3 * fps, mode='nearest')
    C = Rot.from_rotvec(yaw[:, None] * [0., 1., 0.]).as_matrix(); own = np.einsum('fji,fbj->fbi', C, P - at[:, None]); turn = np.einsum('fji,fbjk->fbik', C, R)
    # two moments alike: the same places, going the same way
    f = np.concatenate([own.reshape(F, -1), np.gradient(own, axis=0).reshape(F, -1) * 12], 1); w = int(.2 * fps); ia = np.arange(w, int(2.2 * fps)); ib = np.arange(F - int(2.6 * fps), F - w); D = np.sqrt(((f[ia][:, None] - f[ib][None]) ** 2).mean(-1)); a, b = np.unravel_index(D.argmin(), D.shape); a, b = int(ia[a]), int(ib[b]); N = b - a
    print(f'joined {b / fps:.2f} s to {a / fps:.2f} s, {D.min() * 1000:.1f} mm unlike; round in {N / fps:.2f} s')
    # local turns: each bone from the one it hangs on
    L = np.stack([turn[:, i] if par[i] < 1 else np.einsum('fji,fjk->fik', turn[:, par[i]], turn[:, i]) for i in range(len(names))], 1); k = np.arange(a, b); hips = own[:, pel]
    q = Rot.from_matrix(L[k].reshape(-1, 3, 3)); Q = q.as_matrix().reshape(N, -1, 3, 3); H = hips[k].copy(); vz = np.diff(at, axis=0, append=at[-1:]); vz = np.einsum('fji,fj->fi', C, vz)[k]; vy = np.diff(yaw, append=yaw[-1:])[k]
    # over the last moments she goes over into what came before the start
    for i in range(w):
        u = ease((i + 1) / (w + 1)); j, s = N - w + i, a - w + i; d = Rot.from_matrix(np.swapaxes(Q[j], -1, -2) @ L[s]).as_rotvec() * u; Q[j] = Q[j] @ Rot.from_rotvec(d).as_matrix(); H[j] = H[j] * (1 - u) + hips[s] * u
        V = np.einsum('ji,j->i', C[s], at[s + 1] - at[s]); vz[j] = vz[j] * (1 - u) + V * u; vy[j] = vy[j] * (1 - u) + (yaw[s + 1] - yaw[s]) * u
    vy += (np.sign(vy.sum()) * np.pi - vy.sum()) / N; y = np.concatenate([[0], np.cumsum(vy)]); go = np.einsum('fij,fj->fi', Rot.from_rotvec(y[:-1, None] * [0., 1., 0.]).as_matrix(), vz)
    x = np.concatenate([[[0, 0, 0]], np.cumsum(go, 0)])
    n = round(N / fps * OUT); t = np.arange(n + 1) * N / n; T = np.arange(N + 1); close = lambda z: np.concatenate([z, z[:1]]); at_ = lambda z: np.stack([np.interp(t, T, z[:, c]) for c in range(z.shape[1])], 1); r = lambda v: np.round(v, 5).tolist()
    res = dict(seconds=N / fps, frames=n + 1, hips=r(at_(close(H))), travel=r(np.c_[at_(x)[:, [0, 2]], np.interp(t, T, y)]), bones={})
    for i, nm in enumerate(names):
        if i == 0: continue
        z = Slerp(T, Rot.from_matrix(close(Q[:, i])))(t).as_quat(); z[1:] *= np.cumprod(np.sign((z[1:] * z[:-1]).sum(1)))[:, None]
        still = np.abs(z - z[0]).max() < 1e-4; res['bones'][nm] = r(z[:1] if still else z)
    json.dump(res, open(out, 'w'), separators=(',', ':')); print('goes', np.round(x[-1], 3), 'and back again; heading', round(np.degrees(y[-1]), 1), '; keeps still:', sum(len(v) == 1 for v in res['bones'].values()), 'of', len(names) - 1)


if __name__ == '__main__': main(*sys.argv[1:3])
