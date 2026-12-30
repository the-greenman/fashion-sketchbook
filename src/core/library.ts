import { isMeasure, MEASURES, type Measure } from './measures.ts'
import type { Fabric } from './sim.ts'
import kinds from '../library/kinds.json'
import makings from '../library/makings.json'
import necklines from '../library/necklines.json'
import hems from '../library/hems.json'
import edges from '../library/edges.json'
import sleeves from '../library/sleeves.json'
import cloths from '../library/cloths.json'
import prints from '../library/prints.json'
import poses from '../library/poses.json'

/**
 * The library: what garments, shapes, cloths, prints and poses there are. It is data, kept in `src/library`, and this file is its only reader.
 * `readLibrary` checks it once and refuses it in words that name the entry, so nothing after it has to ask whether an entry is whole.
 * An entry may only name what is there: a making, a shelf of shapes, a block the engine has.
 */
export type Side = 'front' | 'back'
/** A standard element of a garment that is said and not drawn, such as how it opens. The plain choice comes first. It is offered, and marked, on its side. */
export interface Making { id: string; name: string; side: Side | 'all'; choices: readonly { id: string; name: string; /** it is a piece of cloth of its own */ piece?: SewnOn; /** the garment opens there */ opens?: Opening; /** a piece that lies on the garment */ patch?: Patch }[] }
/** Where a garment opens to be put on, and what closes it. `long` is how far down from its top edge, in metres: left out, as far as its kind says, or all the way. */
export interface Opening { at: (typeof OPENS)[number]; with: (typeof CLOSES)[number]; long?: number }
export const OPENS = ['front', 'back', 'side'] as const, CLOSES = ['zip', 'buttons'] as const
/** A piece sewn to a free edge. `key` names it in saved work, `edge` says which edge it asks for, `deep` how far it reaches from there, in metres. */
export interface SewnOn { key: string; name: string; edge: (typeof FREE)[number]; deep: number; /** it does not stand up from that edge, and lies down on the garment */ lies?: true }
/** A piece sewn on to the front of a garment, as a pocket is, in metres: how `wide` and `deep` it is cut, how far `down` from the waist its opening lies (less than nothing: above it), and how far `out` from the middle its own middle is. On `both` sides, or on the wearer's left. */
export interface Patch { key: string; name: string; wide: number; deep: number; down: number; out: number; both?: true }
/** the free edges a piece can be sewn to so far */
export const FREE = ['waist', 'cuff', 'neck'] as const
/** What a shelf of shapes can be put on: a stretch of the edge, the sleeves, or the cut edge of the hem. */
export const WHERES = ['neck', 'hem', 'sleeve', 'edge'] as const
export type Where = (typeof WHERES)[number]
/** The pattern blocks the engine can cut. A kind of garment names the ones it is made of. */
export const BLOCKS = ['bodice', 'skirt', 'trousers'] as const
export type Block = (typeof BLOCKS)[number]
/** A kind of garment, as one whole: how it is spoken of, what it is cut from, which makings fit it, and which shelves of shapes. The order of the kinds is the order they are worn in, from the skin out. */
export interface KindOf {
  id: string; name: string; many: string; /** as in "A skirt" */ a: string; /** as in "this skirt" */ this: string
  /** a pattern can be cut for it, and this is its place among those offered */ offered?: number
  /** the blocks its pattern is cut from */ blocks: readonly Block[]
  /** it hangs from its own top edge, the waist */ hung?: true
  /** how far down from the neck a back that opens goes, in metres. Left out: to the hem */ backOpens?: number
  /** which measurements of a body its pieces follow, the ones to begin with first */ measures: readonly Measure[]
  makings: readonly Making[]; shapes: readonly Where[]
}
/** A shape for a stretch of the edge, without a size. See `detail.ts` for what the numbers mean. */
export interface Shape { id: string; name: string; /** metres from the end pin down to the middle, when `mid` is 1 */ deep: number; /** where the middle is, in `v`; and whether the thread turns a corner there */ mid: number; sharp?: true; /** the pins between the middle and the end, from the middle outwards */ pins: readonly (readonly [u: number, v: number, corner?: 1])[] }
/** A sleeve said instead of drawn. `length` is a share of shoulder to wrist, `width` is times the fitted sleeve at shares of its length. */
export interface SleeveStyle { id: string; name: string; length: number; width: readonly (readonly [share: number, times: number])[]; /** a head cut wider and taller than its armhole and gathered onto it */ head?: { wide: number; tall: number }; /** the end drawn in to the arm */ drawnIn?: boolean }
/** What cloth is: how it falls and how its surface looks. It has no colour and no print. */
export const SURFACES = ['smooth', 'twill', 'knit', 'wool'] as const
export interface Cloth { id: string; name: string; fabric: Fabric; surface: (typeof SURFACES)[number]; shine?: true; /** share of light it lets through */ sheer?: number }
/**
 * What is printed on it: one square repeat, drawn with flat shapes and lines. It has no cloth and no ground colour.
 * A place in the repeat is x to the right and y down, 0 to 100. What runs over an edge comes in again at the other side, so nothing has to be cut to fit.
 * A colour is `dark` or `light`, which are a shade and a tint of whatever the cloth is dyed, or #rrggbb.
 */
export type PrintMark = { /** where it lies: once for each place. A path may leave it out, and lies as it is written */ at?: readonly (readonly [number, number])[]; fill?: string; line?: string; /** how wide the line is */ width?: number } & ({ shape: 'dot'; r: number } | { shape: 'box'; w: number; h: number } | { shape: 'path'; /** M L H V C Q Z, all in capitals, as in an SVG path */ d: string })
export interface Print { id: string; name: string; /** how many repeats go across `ACROSS` metres of cloth */ times: number; marks: readonly PrintMark[] }
export const ACROSS = 0.4
/**
 * How a hem is cut: one repeat, said again and again along it. `wide` is how long one repeat is and `deep` how far its tips reach, in metres of cloth.
 * `line` goes from one end of the repeat to the other: how far along, and how far down, both 0 to 100. The tips reach down to the hem as it was drawn.
 */
export interface Edging { name: string; wide: number; deep: number; line: readonly (readonly [number, number])[] }
/** How the figure can stand on a page. The angles are explained in `pose.ts`. */
export const LEANS = ['hips', 'back', 'shoulders', 'arm_l', 'fore_l', 'arm_r', 'fore_r', 'thigh_l', 'calf_l', 'thigh_r', 'calf_r'] as const
export interface Stand { id: string; name: string; /** none is the straight figure */ pose?: Record<(typeof LEANS)[number], number> }
export interface Library { kinds: readonly KindOf[]; makings: readonly Making[]; necklines: readonly Shape[]; hems: readonly Shape[]; edges: readonly (Edging & { id: string })[]; sleeves: readonly SleeveStyle[]; cloths: readonly Cloth[]; prints: readonly Print[]; poses: readonly Stand[] }

type Row = Record<string, unknown>
const count = (v: unknown, a = -Infinity, b = Infinity): v is number => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b
/** Read how large a print is and what is drawn in it, or say in words what is wrong. The library is read with this, and a print somebody makes. */
export function readPrint(x: { times?: unknown; marks?: unknown }, no: (why: string) => never): Pick<Print, 'times' | 'marks'> {
  const times = x.times; if (!count(times, 1, 16) || times % 1) return no('how many times it repeats across 40 cm of cloth is a whole number from 1 to 16.')
  const l = x.marks; if (!Array.isArray(l)) return no('its marks are a list.'); if (l.length > 80) no('it has at most 80 marks. One mark can lie in many places.')
  const colour = (v: unknown) => v === 'dark' || v === 'light' || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)), has: Record<string, string[]> = { dot: ['r'], box: ['w', 'h'], path: ['d'] }
  const marks = l.map((m: Row, i): PrintMark => {
    const bad = (why: string): never => no(`mark ${i + 1}: ${why}`), own = m && typeof m === 'object' ? has[m.shape as string] : undefined; if (!own) return bad('its shape is dot, box or path.')
    const odd = Object.keys(m).find((k) => !['shape', 'at', 'fill', 'line', 'width', ...own].includes(k)); if (odd) bad(`a ${m.shape} has nothing called ${odd}.`)
    for (const k of own) if (k === 'd' ? typeof m.d !== 'string' || m.d.length > 4000 || !/^\s*M[\sMLHVCQZ\d.,-]*$/.test(m.d) || (m.d.match(/-?\d*\.?\d+/g) ?? []).some((n) => !count(+n, -100, 200)) : !count(m[k], 0.1, 100)) bad(k === 'd' ? 'a path is written with M L H V C Q Z in capitals, begins with M, and stays within -100 and 200.' : `its ${k} is a number from 0.1 to 100, in hundredths of the repeat.`)
    if (m.at === undefined ? m.shape !== 'path' : !Array.isArray(m.at) || !m.at.length || !m.at.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => count(v, -100, 200)))) bad('where it lies is a list of places [x, y], in hundredths of the repeat.')
    if (m.fill === undefined && m.line === undefined) bad('it needs a fill, a line or both.'); for (const k of ['fill', 'line']) if (m[k] !== undefined && !colour(m[k])) bad(`its ${k} is dark, light or #rrggbb.`); if (m.line !== undefined ? !count(m.width, 0.1, 50) : m.width !== undefined) bad('a line has a width from 0.1 to 50, and only a line has one.')
    return m as unknown as PrintMark
  })
  if (marks.reduce((n, m) => n + (m.at?.length ?? 1), 0) * times ** 2 > 20000) no('that is too much to draw. Fewer marks, or fewer repeats.')
  return { times, marks }
}
/** Read an edge, or say in words what is wrong. The library is read with this, and an edge somebody makes. */
export function readEdging(x: { wide?: unknown; deep?: unknown; line?: unknown }, no: (why: string) => never): Omit<Edging, 'name'> {
  const { wide, deep, line: l } = x; if (!count(wide, 0.015, 0.4)) return no('one repeat is 0.015 to 0.4 metres wide.'); if (!count(deep, 0.005, 0.2)) return no('it is 0.005 to 0.2 metres deep.')
  if (!Array.isArray(l) || l.length < 3 || l.length > 40 || !l.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => count(v, 0, 100)))) return no('its line is a list of 3 to 40 places [along, down], each from 0 to 100.')
  const line = l as [number, number][]; if (line[0][0] !== 0 || line.at(-1)![0] !== 100 || line[0][1] !== line.at(-1)![1]) no('its line goes from 0 to 100 along, and ends as far down as it began, so that the repeats join.')
  if (line.some((p, i) => i && p[0] < line[i - 1][0])) no('its line never goes back on itself: each place is as far along as the one before it, or further.'); if (Math.max(...line.map((p) => p[1])) !== 100) no('its deepest place is 100 down.')
  if ((wide / line.length) < 0.003) no('that is too fine to cut. Fewer places, or a wider repeat.')
  return { wide, deep, line }
}
/** Read a library, or refuse it in words that say which entry is wrong and why. */
export function readLibrary(raw: { [K in keyof Library]: unknown }): Library {
  const list = (shelf: keyof Library): Row[] => {
    const l = raw[shelf], ids = new Set<unknown>(); if (!Array.isArray(l) || !l.length) throw new Error(`The library has no ${shelf}.`)
    l.forEach((x: Row, i) => { if (typeof x?.id !== 'string' || !/^[a-z][a-zA-Z-]*$/.test(x.id)) throw new Error(`${shelf}, entry ${i + 1}: it needs an id of letters.`); if (typeof x.name !== 'string' || !x.name) throw new Error(`${shelf}, ${x.id}: it needs a name.`); if (ids.has(x.id)) throw new Error(`${shelf}, ${x.id}: there are two of them.`); ids.add(x.id) })
    return l
  }
  /** Go through a shelf. `allowed` is every key an entry may have, so a misspelt one is found and not ignored. */
  const each = <T>(shelf: keyof Library, allowed: string[], check: (x: Row, no: (why: string) => never) => T): T[] => list(shelf).map((x) => {
    const no = (why: string): never => { throw new Error(`${shelf}, ${x.id}: ${why}`) }, odd = Object.keys(x).find((k) => !['id', 'name', ...allowed].includes(k)); if (odd) no(`nothing is called ${odd}.`); return check(x, no)
  })
  const num = (v: unknown, a = -Infinity, b = Infinity): v is number => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b, text = (v: unknown) => typeof v === 'string' && v.length > 0, flag = (v: unknown) => v === undefined || v === true
  const all = (v: unknown, ok: (x: unknown) => boolean): v is unknown[] => Array.isArray(v) && v.every(ok)

  const makings = each('makings', ['side', 'choices'], (x, no) => {
    if (!['front', 'back', 'all'].includes(x.side as string)) no('its side is front, back or all.')
    const c = x.choices as Row[]; if (!all(c, (q) => text((q as Row)?.id) && text((q as Row)?.name)) || c.length < 2 || new Set(c.map((q) => q.id)).size < c.length) no('it needs two or more choices, each with an id of its own and a name.')
    for (const { piece: p } of c as { piece?: Row }[]) if (p !== undefined && !(p && text(p.key) && /^[a-z-]+$/.test(p.key as string) && text(p.name) && FREE.includes(p.edge as (typeof FREE)[number]) && num(p.deep, 0.01, 0.2) && (p.lies === undefined || (p.lies === true && p.edge === 'neck')))) no(`a piece that is sewn on has a key in small letters, a name, an edge (${FREE.join(', ')}) and how deep it is, 0.01 to 0.2 metres. Only one at the neck lies down.`)
    for (const { opens: o } of c as { opens?: Row }[]) if (o !== undefined && !(o && OPENS.includes(o.at as Opening['at']) && CLOSES.includes(o.with as Opening['with']) && (o.long === undefined || num(o.long, 0.05, 1)))) no(`where it opens is ${OPENS.join(', ')}, with ${CLOSES.join(' or ')}, and how far down, 0.05 to 1 metre.`)
    for (const { patch: p } of c as { patch?: Row }[]) if (p !== undefined && !(p && text(p.key) && /^[a-z-]+$/.test(p.key as string) && text(p.name) && num(p.wide, 0.05, 0.3) && num(p.deep, 0.05, 0.3) && num(p.down, -0.4, 0.8) && num(p.out, (p.wide as number) / 2, 0.3) && (p.both === undefined || p.both === true))) no('a piece that lies on the garment has a key in small letters, a name, how wide and how deep it is, 0.05 to 0.3 metres, how far down from the waist, and how far out from the middle.')
    return x as unknown as Making
  })
  const kinds = each('kinds', ['many', 'a', 'this', 'offered', 'blocks', 'hung', 'backOpens', 'measures', 'makings', 'shapes'], (x, no): KindOf => {
    for (const k of ['many', 'a', 'this']) if (!text(x[k])) no(`it does not say how it is spoken of: ${k}.`)
    const blocks = x.blocks ?? []; if (!all(blocks, (b) => BLOCKS.includes(b as Block))) no(`the blocks are ${BLOCKS.join(', ')}.`)
    if (x.offered !== undefined && (!num(x.offered, 1) || !(blocks as unknown[]).length)) no('it is offered to be cut, so it needs a place and the blocks it is cut from.')
    if (!flag(x.hung) || (x.hung && (blocks as unknown[]).includes('bodice'))) no('it cannot hang from the waist and have a bodice.')
    if (x.backOpens !== undefined && !num(x.backOpens, 0.05, 2)) no('how far its back opens is in metres.')
    const measures = x.measures ?? []; if (!all(measures, (m) => typeof m === 'string' && isMeasure(m)) || !!(measures as unknown[]).length !== (x.offered !== undefined)) no(`what is cut has measurements, of ${Object.keys(MEASURES).join(', ')}.`)
    if (!all(x.shapes, (w) => WHERES.includes(w as Where))) no(`the shelves of shapes are ${WHERES.join(', ')}.`)
    const own = all(x.makings, text) ? x.makings.map((id) => makings.find((m) => m.id === id) ?? no(`there is no making called ${id}.`)) : no('its makings are a list of ids.')
    return { ...(x as unknown as KindOf), blocks: blocks as Block[], measures: measures as Measure[], makings: own }
  })
  const places = kinds.flatMap((k) => k.offered ?? []); if (new Set(places).size < places.length) throw new Error('kinds: two of them are offered at the same place.')
  const edge = (shelf: 'necklines' | 'hems') => each(shelf, ['deep', 'mid', 'sharp', 'pins'], (x, no) => {
    if (!num(x.deep, 0.001, 1) || !num(x.mid) || !flag(x.sharp)) no('it needs how deep it is in metres, and where its middle is.')
    if (!all(x.pins, (p) => Array.isArray(p) && p.length >= 2 && p.length <= 3 && num(p[0], 0, 1) && num(p[1]) && (p[2] === undefined || p[2] === 1))) no('each pin is how far out it is, 0 to 1, how far down, and 1 if it is a corner.')
    return x as unknown as Shape
  })
  const edges = each('edges', ['wide', 'deep', 'line'], (x, no) => ({ id: x.id as string, name: x.name as string, ...readEdging(x, no) }))
  const sleeves = each('sleeves', ['length', 'width', 'head', 'drawnIn'], (x, no) => {
    if (!num(x.length, 0.05, 1.2)) no('its length is a share of shoulder to wrist.')
    const w = x.width; if (!all(w, (p) => Array.isArray(p) && p.length === 2 && num(p[0], 0, 1) && num(p[1], 0.5, 10)) || w.length < 2 || (w as number[][]).some((p, i, l) => i && p[0] <= l[i - 1][0])) no('its width is said at two or more places, from the shoulder down.')
    const h = x.head as Row | undefined; if (h && (!num(h.wide, 1, 5) || !num(h.tall, 1, 5))) no('its head is times as wide and times as tall as the armhole’s.'); if (!flag(x.drawnIn)) no('drawnIn is true or left out.')
    return x as unknown as SleeveStyle
  })
  const cloths = each('cloths', ['surface', 'fabric', 'shine', 'sheer'], (x, no) => {
    const f = x.fabric as Row | undefined; if (!SURFACES.includes(x.surface as Cloth['surface'])) no(`its surface is one of ${SURFACES.join(', ')}.`)
    if (!f || !num(f.weight, 0.01, 2) || !['stretch', 'stiffness', 'life'].every((k) => num(f[k], 0, 1))) no('its fabric needs a weight in kilos a square metre, and stretch, stiffness and life from 0 to 1.')
    if (!flag(x.shine) || (x.sheer !== undefined && !num(x.sheer, 0, 1))) no('shine is true or left out, and sheer is from 0 to 1.')
    return x as unknown as Cloth
  })
  const prints = each('prints', ['times', 'marks'], (x, no): Print => ({ id: x.id as string, name: x.name as string, ...readPrint(x, no) }))
  const poses = each('poses', ['pose'], (x, no) => { const p = x.pose as Row | undefined; if (p && (Object.keys(p).length !== LEANS.length || !LEANS.every((k) => num(p[k], -180, 180)))) no(`a pose says, in degrees, ${LEANS.join(', ')}.`); return x as unknown as Stand })
  return { kinds, makings, necklines: edge('necklines'), hems: edge('hems'), edges, sleeves, cloths, prints, poses }
}
/** The library that comes with the sketchbook. */
export const LIBRARY = readLibrary({ kinds, makings, necklines, hems, edges, sleeves, cloths, prints, poses })
