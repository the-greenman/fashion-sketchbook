import { expect, test } from 'vitest'
import type { Cutter, Order } from '../src/core/cutter.ts'
import type { Pt } from '../src/core/geom.ts'
import { CUT } from '../src/core/kind.ts'

const both = (h: Pt[]): Pt[] => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])]
/** Shapes any cutter must manage: drawn by hand on the figure, in body metres. */
export const ORDERS: Record<string, Order> = {
  dress: { kind: 'dress', front: both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]) },
  top: { kind: 'top', front: both([[0, 1.5], [0.05, 1.53], [0.075, 1.6], [0.08, 1.69], [0.13, 1.679], [0.125, 1.56], [0.143, 1.47], [0.112, 1.36], [0, 1.352]]) },
  skirt: { kind: 'skirt', front: both([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]]) },
  trousers: { kind: 'trousers', front: both([[0, 1.1], [0.16, 1.1], [0.19, 0.2], [0.06, 0.2], [0.02, 0.78], [0, 0.78]]) },
}
const wider = (o: Order): Order => ({ ...o, front: o.front.map(([x, y]): Pt => [x * (y < 1 ? 1.25 : 1), y]) })

/**
 * What the sketchbook relies on from a pattern engine, and nothing more. A new engine calls this from its own test file:
 * `contract('mine', () => myCutter(figure))`. Passing it is what "can be swapped in" means.
 */
export function contract(name: string, make: () => Cutter | Promise<Cutter>) {
  test(`${name}: every kind the sketchbook offers to cut has a shape here, so a new kind cannot be offered without an engine that cuts it`, () => { expect(Object.keys(ORDERS).sort()).toEqual([...CUT].sort()); for (const [k, o] of Object.entries(ORDERS)) expect(o.kind).toBe(k) })
  test.each(Object.entries(ORDERS))(`${name}: a %s is cut into a mesh the solver and the screen can take`, async (_, order) => {
    const c = await make(); expect(c.refuses(order)).toBeUndefined(); const g = c.cut(order), n = g.positions.length / 3
    expect(n).toBeGreaterThan(50); expect(g.positions.every(Number.isFinite)).toBe(true); expect(g.uvs).toHaveLength(n * 2); expect(g.hold).toHaveLength(n); expect(g.skinIndex).toHaveLength(n * 4); expect(g.skinWeight).toHaveLength(n * 4)
    for (const tri of [g.front, g.back]) { expect(tri.length % 3).toBe(0); expect(tri.length).toBeGreaterThan(0); expect(Math.max(...tri)).toBeLessThan(n) }
    expect(g.stride).toBeGreaterThan(0); expect(g.stride).toBeLessThanOrEqual(1)
    let low = Infinity, high = -Infinity; for (let i = 1; i < g.positions.length; i += 3) { low = Math.min(low, g.positions[i]); high = Math.max(high, g.positions[i]) }
    const ys = order.front.map((p) => p[1]); expect(low).toBeGreaterThan(Math.min(...ys) - 0.15); expect(high).toBeLessThan(Math.max(...ys) + 0.15) // it is where it was drawn
  })
  test.each(Object.entries(ORDERS))(`${name}: the pieces of a %s have keys that a change of shape does not change`, async (_, order) => {
    const c = await make(), panels = (o: Order) => c.cut(o).pattern!.panels.filter((p) => p.lines.length), a = panels(order), keys = a.map((p) => p.key)
    expect(keys.length).toBeGreaterThan(0); expect(new Set(keys).size).toBe(keys.length); for (const k of keys) expect(k).toMatch(/^[a-z]+(-[a-z]+)*(\.[a-z]+(-[a-z]+)*)*$/)
    for (const k of keys) if (/\.[lr]$/.test(k)) expect(keys, `the twin of ${k}`).toContain(k.replace(/.$/, k.endsWith('l') ? 'r' : 'l'))
    for (const p of a) { expect(p.name.length).toBeGreaterThan(0); expect(p.lines[0].length).toBeGreaterThan(2) }
    expect(panels(wider(order)).map((p) => p.key)).toEqual(keys)
  })
  test(`${name}: a later layer is cut to go over an earlier one, and what cannot be cut is refused in words or thrown`, async () => {
    const c = await make(), girth = (o: Order) => { const g = c.cut(o); let s = 0; for (let i = 0; i < g.positions.length; i += 3) s += Math.hypot(g.positions[i], g.positions[i + 2]); return s / (g.positions.length / 3) }
    expect(girth({ ...ORDERS.top, layer: 2 })).toBeGreaterThanOrEqual(girth(ORDERS.top))
    const wrong: Order = { ...ORDERS.skirt, kind: 'trousers', front: ORDERS.skirt.front.map(([x, y]) => [x, Math.max(y, 1.05)]) }, why = c.refuses(wrong); if (why === undefined) expect(() => c.cut(wrong)).toThrow(); else expect(why.length).toBeGreaterThan(8) // nothing that short has legs to cut
  })
}
