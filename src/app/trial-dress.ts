import { taut } from '../core/edge.ts'
import { inside, type Pt } from '../core/geom.ts'
import type { Found, Scene } from './pointing.ts'

/** Tests only: the dress and the figure of the trials, on a sheet of 600 by 900. The middle of the figure is at 300. */
export const CX = 300
export const mir = ([x, y]: Pt): Pt => [2 * CX - x, y]
export const d = (l: Pt[], shut = false) => 'M' + l.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L') + (shut ? 'Z' : '')
const PINS: [name: string, x: number, y: number, corner?: true][] = [['neck', 0, 165], ['shoulder', 52, 168, true], ['underarm', 92, 218], ['waist', 70, 300], ['hip', 108, 380], ['knee', 116, 620], ['hem corner', 108, 772, true], ['hem', 0, 778]]
const PULLED = taut(PINS.map(([id, x, y, corner]) => ({ id, p: [x, y] as Pt, ...(corner && { corner }) }))), out = ([x, y]: Pt): Pt => [CX + x, y]
/** the thread from one pin to another, on the right */
const part = (a: number, b: number): Pt[] => PULLED.pins.slice(a, b + 1).flatMap(({ p }, i) => [out(p), ...(a + i < b ? PULLED.runs[a + i].map(out) : [])])
const both = (id: string, line: Pt[]) => [{ id: `${id}, right`, line }, { id: `${id}, left`, line: line.map(mir) }], across = (half: Pt[]) => [...half.map(mir).reverse(), ...half.slice(1)]
const right = part(0, 7)
export const DRESS: Pt[] = [...right, ...right.slice(1, -1).map(mir).reverse()]
const upper = part(0, 3), lower = part(3, 7), mid = (y: number): Pt => [CX, y], waist: Pt[] = [mir(lower[0]), lower[0]]
const skirt = [mid(300), ...lower]
export const SEAMS = [waist, [mid(300), mid(778)]]
export const SCENE: Scene = {
  pins: PINS.flatMap(([id, x, y]) => (x ? [{ id: `${id}, right`, at: [CX + x, y] as Pt }, { id: `${id}, left`, at: [CX - x, y] as Pt }] : [{ id, at: [CX, y] as Pt }])),
  lines: [{ id: 'neckline', line: across(part(0, 1)) }, { id: 'hem', line: across([...part(6, 7)].reverse()) }, { id: 'waist seam', line: waist }, { id: 'middle seam', line: SEAMS[1] }, ...both('armhole', part(1, 2)), ...both('side', part(2, 6))],
  pieces: [{ id: 'bodice', outline: [...upper, ...upper.slice(1).map(mir).reverse()] }, { id: 'skirt, right', outline: skirt }, { id: 'skirt, left', outline: skirt.map(mir) }], buttons: [],
}
export const STAIN: Pt = [352, 540]
/** The figure, as thin pale lines: half of it, and its mirror. */
const HALF = 'M300 28C324 28 333 48 331 70C329 92 316 108 312 116L313 140C330 152 356 156 368 168C384 184 388 230 394 276C400 318 412 350 420 386L426 420C424 432 414 430 411 418L400 380C388 346 378 322 372 284L362 226C360 262 356 280 356 300C362 340 376 366 374 412C372 480 352 540 350 590C356 650 342 720 334 792L342 836C334 846 318 846 314 836L312 780C306 700 310 640 308 590L300 440'
export const FIGURE = [HALF, HALF.replace(/([\d.]+) ([\d.]+)/g, (_, x, y) => `${600 - +x} ${y}`)]

export const says = (f?: Found): string => {
  if (!f) return 'nothing that has a name'; if (f.what === 'whole') return 'the whole dress'; if (f.what === 'button') return `the button “${f.id}”`
  const side = (id: string) => { const [n, s] = id.split(', '); return `the ${n}${s ? ` on the ${s}` : ''}` }
  if (f.what === 'pin') return side(f.id).replace(/^the ([\w ]+?)( on the|$)/, 'the pin at the $1$2')
  if (f.what === 'stretch') return `a stretch of ${side(f.id)}, ${Math.round((f.to - f.from) * 100)} hundredths of it`
  if (f.what === 'place') return `a place on ${side(SCENE.pieces.find((p) => inside(p.outline, ...f.at))?.id ?? 'cloth')}`
  return side(f.id)
}
/** Ten things to point out. Left and right are as you see them. */
export const TASKS: { ask: string; is: Found }[] = [
  { ask: 'The pin at the waist, on the left', is: { what: 'pin', id: 'waist, left' } },
  { ask: 'The whole neckline', is: { what: 'line', id: 'neckline' } },
  { ask: 'Only the left half of the hem', is: { what: 'stretch', id: 'hem', from: 0, to: 0.5 } },
  { ask: 'The seam round the waist', is: { what: 'line', id: 'waist seam' } },
  { ask: 'The right piece of the skirt', is: { what: 'piece', id: 'skirt, right' } },
  { ask: 'The stain', is: { what: 'place', at: STAIN } },
  { ask: 'The whole dress', is: { what: 'whole' } },
  { ask: 'The pin at the shoulder, on the right', is: { what: 'pin', id: 'shoulder, right' } },
  { ask: 'The right side, only from the hip to the knee', is: { what: 'stretch', id: 'side, right', from: 0.29, to: 0.72 } },
  { ask: 'The button “Cut the pattern”', is: { what: 'button', id: 'Cut the pattern' } },
]
