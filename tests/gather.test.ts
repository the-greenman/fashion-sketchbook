import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pagePose, parseBody, snapshot } from '../src/adapters/figure-gltf.ts'
import { laidBefore, onItsWay } from '../src/core/gather.ts'
import { house } from '../src/core/pattern.ts'
import { ORDERS } from './cutter-contract.ts'

const glb = readFileSync('public/body.glb'), body = await parseBody(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer); pagePose(body)

/** a half round piece on a pole, its middle at the front or the back */
function bent(back = false) {
  const grain: number[] = [], worn: number[] = [], s = back ? -1 : 1
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) { const a = ((i / 8 - 0.5) * Math.PI) * 0.9; grain.push(a * 0.2, j * 0.1); worn.push(s * Math.sin(a) * 0.2, 1 + j * 0.1, s * Math.cos(a) * 0.2) }
  return { grain, worn }
}
const apart = (a: ArrayLike<number>, n: number, i: number, j: number) => Math.hypot(...Array.from({ length: n }, (_, q) => a[i * n + q] - a[j * n + q]))

test('a piece lies flat before its own place, in true size, and faces outwards', () => {
  const f = bent(), b = bent(true), n = f.grain.length / 2, of = [...Array(n).fill(0), ...Array(n).fill(1)], grain = [...f.grain, ...b.grain], l = laidBefore(grain, [...f.worn, ...b.worn], of, 2)
  for (const [i, j] of [[0, n - 1], [3, 20], [n, 2 * n - 1]]) expect(apart(l.at, 3, i, j)).toBeCloseTo(apart(grain, 2, i, j), 4)
  expect(l.faces[0][2]).toBeGreaterThan(0.95); expect(l.faces[1][2]).toBeLessThan(-0.95)
  for (let i = 0; i < n; i++) { expect(l.at[i * 3 + 2]).toBeGreaterThan(0.25); expect(l.at[(n + i) * 3 + 2]).toBeLessThan(-0.25) }
})
test('the pieces of real garments lie flat and nowhere run off', () => {
  const fig = snapshot(body)
  for (const o of Object.values(ORDERS)) {
    const g = house(fig).cut(o), p = g.pattern!, idx = [...g.front, ...g.back], of = idx.map((_, c) => p.panel[(c / 3) | 0]), worn = idx.flatMap((v) => [...g.positions.slice(v * 3, v * 3 + 3)]), l = laidBefore(p.grain, worn, of, p.panels.length)
    expect([...l.at].every(Number.isFinite)).toBe(true)
    for (let c = 0; c < idx.length; c += 997) { const e = c - (c % 3); expect(apart(l.at, 3, e, e + 1)).toBeCloseTo(apart(p.grain, 2, e, e + 1), 4); expect(Math.hypot(...[0, 1, 2].map((q) => l.at[c * 3 + q] - worn[c * 3 + q]))).toBeLessThan(1) }
  }
})
test('they go one after another, start flat and all arrive', () => {
  for (const n of [1, 2, 7]) for (let k = 0; k < n; k++) { expect(onItsWay(0, k, n)).toBe(0); expect(onItsWay(1, k, n)).toBe(1) }
  expect(onItsWay(0.4, 0, 4)).toBeGreaterThan(onItsWay(0.4, 1, 4))
})
