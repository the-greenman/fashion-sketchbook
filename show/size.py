"""Puts a real person in place of the drawn figure, and takes the clothes in or out to fit her.

    python show/size.py <folder> <folder for the result>

Every place on her body is known on both figures, so each point of the cloth moves as the body under it does: a hem at the knee stays at the
knee. The flat pieces are changed by the same amount, as a pattern cutter grades a pattern, so the cloth is neither stretched nor slack.
"""
import json, os, shutil, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender'))
import common, model, person
from walk import parents


def save(path, head, arrays):
    at, words, raw = 0, {}, []
    for k, a in arrays.items(): a = np.ascontiguousarray(a); words[k] = dict(type=a.dtype.name, shape=list(a.shape), at=at); b = a.tobytes(); b += b'\0' * (-len(b) % 4); raw.append(b); at += len(b)
    open(path + '.bin', 'wb').write(b''.join(raw)); open(path + '.json', 'w').write(json.dumps(dict(head, arrays=words)))


def skin(P, idx, wgt, M):
    H = np.c_[P, np.ones(len(P))]; return sum(wgt[:, k, None] * np.einsum('vij,vj->vi', M[idx[:, k], :3], H) for k in range(4))


def root(S):
    w, V = np.linalg.eigh(S); return np.einsum('...ij,...j,...kj->...ik', V, np.sqrt(np.maximum(w, 1e-12)), V)


def bridged(P, T, ref, rounds=160):
    """The hollows that cloth hangs across (the seat, between the thighs at the top, between the breasts) filled as a slip would: only ever outwards."""
    e = np.unique(np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1), axis=0); n = len(P); S = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); deg = np.asarray(S.sum(1)); X = P.copy()
    near = lambda c, r: np.clip(1.7 - np.linalg.norm((ref - c) / r, axis=1) * 1.0, 0, 1); a = np.maximum(near((0, 1.07, -.08), (.10, .15, .10)), near((0, .97, 0), (.05, .06, .10)))[:, None]
    for _ in range(rounds):
        f = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); N = np.zeros_like(X); [np.add.at(N, T[:, k], f) for k in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        d = (S @ X) / deg - X; out = np.maximum((d * N).sum(1, keepdims=True), 0); X = X + a * (.6 * out * N + .3 * (d - (d * N).sum(1, keepdims=True) * N))
    return X


def main(src, dst):
    if os.path.abspath(src) != os.path.abspath(dst): shutil.copytree(src, dst, dirs_exist_ok=True, ignore=shutil.ignore_patterns('cache-*', '*-cloth.npz'))
    fh, fig = common.load(f'{src}/figure'); names = fh['names']; fig = {k: v.copy() for k, v in fig.items()}
    if 'person' in fh: raise SystemExit('she has been sized already')
    full, joint = person.shape(person.BODY, model); rest = bridged(full[:model.N], fig['triangles'].astype(int), fig['rest'].astype(float)); B = len(names); J = np.array([joint(n) if n != 'Root' else np.zeros(3) for n in names])
    stand = np.swapaxes(fig['standing'], 1, 2).astype(float); old_bind = np.swapaxes(fig['bind'], 1, 2).astype(float); PAR = parents(names); jold = -old_bind[:, :3, 3]
    new = np.tile(np.eye(4), (B, 1, 1)); new[:, :3, :3] = stand[:, :3, :3]
    for i in range(1, B): p = max(PAR[i], 0); new[i, :3, 3] = new[p, :3, 3] + new[p, :3, :3] @ (J[i] - J[p])
    hip = names.index('pelvis'); new[0] = np.eye(4); bind = np.tile(np.eye(4), (B, 1, 1)); bind[:, :3, 3] = -J
    P0 = fig['positions'].astype(float); P1 = skin(rest, fig['skinIndex'], fig['skinWeight'], new @ bind); lift = np.percentile(P1[:, 1], .1) - np.percentile(P0[:, 1], .1); mid = P1[P1[:, 1] < .1].mean(0) - P0[P0[:, 1] < .1].mean(0)
    new[1:, :3, 3] -= [mid[0], lift, mid[2]]; P1 -= [mid[0], lift, mid[2]]
    save(f'{dst}/figure', dict(fh, person=person.BODY), dict(fig, positions=P1.astype(np.float32), rest=rest.astype(np.float32), standing=np.swapaxes(new, 1, 2).astype(np.float32), bind=np.swapaxes(bind, 1, 2).astype(np.float32), ref=fig['rest']))
    print('height %.2f m, was %.2f' % (np.ptp(rest[:, 1]), np.ptp(fig['rest'][:, 1])))
    T = fig['triangles'].astype(int); nrm = np.zeros_like(P0); fn = np.cross(P0[T[:, 1]] - P0[T[:, 0]], P0[T[:, 2]] - P0[T[:, 0]]); [np.add.at(nrm, T[:, k], fn) for k in range(3)]; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
    arm = np.array([any(q in n for q in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) for n in names])
    share = (fig['skinWeight'] * arm[fig['skinIndex']]).sum(1)
    for o in json.load(open(f'{src}/show.json'))['outfits']:
        for g in o['garments']:
            h, A = common.load(f'{src}/{g["file"]}'); A = {k: v.copy() for k, v in A.items()}; X = A['positions'].astype(float); t = A['triangles'].astype(int); n = len(X)
            mine = (A['skinWeight'] * arm[A['skinIndex']]).sum(1)  # a sleeve goes with the arm in it, not with the hip beside it
            tree = cKDTree(np.c_[P0, share * .4]); d, i = tree.query(np.c_[X, mine * .4], k=60); w = np.exp(-(d ** 2 - d[:, :1] ** 2) / (2 * (.018 + .35 * d[:, :1]) ** 2)); w /= w.sum(1, keepdims=True); move = np.einsum('vk,vki->vi', w, (P1 - P0)[i])
            e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); S = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); S.data[:] = 1; deg = np.asarray(S.sum(1))
            for _ in range(int((.03 / h['spacing']) ** 2)): move = .5 * move + .5 * (S @ move) / deg
            Y = X + move
            G = A['grain'].astype(float); Dg = np.stack([G[:, 1] - G[:, 0], G[:, 2] - G[:, 0]], -1); ok = np.abs(np.linalg.det(Dg)) > 1e-9; inv = np.zeros_like(Dg); inv[ok] = np.linalg.inv(Dg[ok])
            def metric(Q): F = np.stack([Q[t[:, 1]] - Q[t[:, 0]], Q[t[:, 2]] - Q[t[:, 0]]], -1) @ inv; return np.einsum('tji,tjk->tik', F, F) + np.eye(2) * 1e-6
            c0 = root(metric(X)); c0i = np.linalg.inv(c0); U = root(c0i @ metric(Y) @ c0i); U[~ok] = np.eye(2); q_, V_ = np.linalg.eigh(U); U = np.einsum('tij,tj,tkj->tik', V_, np.clip(q_, .6, 1.5), V_)
            tri = coo_matrix((np.ones(3 * len(t)), (np.repeat(np.arange(len(t)), 3), t.ravel())), (len(t), n)).tocsr(); area = np.maximum(np.abs(np.linalg.det(Dg)), 1e-12); pan = A['panel'].astype(int)
            for q in np.unique(pan):  # smoothly, within each piece
                k = pan == q; Q = tri[k]; u = U[k].reshape(-1, 4) - np.eye(2).ravel(); a = area[k][:, None]
                for _ in range(int((.03 / h['spacing']) ** 2)): u = (Q @ ((Q.T @ (u * a)) / np.maximum(Q.T @ a, 1e-15))) / 3
                U[k] = u.reshape(-1, 2, 2) + np.eye(2)
            A['grain'] = np.einsum('tci,tij->tcj', G, U).astype(np.float32); A['positions'] = Y.astype(np.float32); s = np.linalg.eigvalsh(.5 * (U + np.swapaxes(U, 1, 2)))
            print(g['name'], 'sizes: across/along between', np.percentile(s, [2, 50, 98]).round(2), 'hem %.2f -> %.2f' % (X[:, 1].min(), Y[:, 1].min())); save(f'{dst}/{g["file"]}', dict(h, spacing=h['spacing'] * float(np.median(s))), A)


if __name__ == '__main__': main(*sys.argv[1:3])
