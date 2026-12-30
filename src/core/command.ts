import * as B from './book.ts'
import { frameOf, LONGEST_ROW, MOST_PLACED, NARROWEST, SIDES, WIDEST, type Placed } from './placed.ts'
import { CLOTHS, namesOfPiece, PRINTS, twins, type PieceMade } from './cloth.ts'
import { readEdging, readPrint, type Edging } from './library.ts'
import { EDGES, putShape, SHAPES, shelf } from './detail.ts'
import { apart, backOf, bringBack, frontOf, addPin, lay, letGo, movePin, pinCorner, pinsOf, takePin, type Edge } from './edge.ts'
import type { EdgeOf } from './garment.ts'
import { even, type Pt } from './geom.ts'
import { addNote, changeNote, NOTE_KINDS, takeNote, type About, type NoteKind } from './note.ts'
import { MEASURES, type Measure, type Sizes } from './measures.ts'
import { FURTHEST } from './moved.ts'
import { CUT, HUNG, KINDS, kindSaid, makingsFor, saidOf, topOf, type Where } from './kind.ts'
import { POSES, samePose } from './pose.ts'

/**
 * A change to the notebook as plain data: what to do, to which garment, with what. Whoever asks (you at the screen, or an
 * assistant with no screen at all) asks the same way, and it is checked and done in this one place. A change that carries
 * pixels, such as a pen stroke, is not a command: it is yours alone.
 */
export interface Command { do: string; [key: string]: unknown }
export type Who = 'you' | 'assistant'
/** What a command cannot work out from the book: what a garment's pattern is cut into, and whether a pattern can be cut for it at all. */
export interface World { /** the figure's own measurements */ sizes?(): Sizes; /** why its pieces cannot be cut for its measurements. Nothing if they can, or if nobody can tell yet */ unsized?(g: Garment): string | undefined; pieces(g: Garment): { key: string; name: string; /** its size as cut, in metres */ wide?: number; tall?: number }[]; fits(g: Garment): boolean; /** as far as its sewn cloth shows on the pattern’s sheet, from the lowest left to the highest right: a sleeve from the library hangs outside the drawn edge */ reach?(g: Garment): [Pt, Pt] | undefined; /** the edges of its pieces that can be moved, and the moved ones that were left out, by `piece/edge`, and why */ edges(g: Garment): { edges: EdgeOf[]; unmoved: Record<string, string>; /** parts asked for that could not be sewn on, by the edge they go on, and why */ unsewn?: Record<string, string> }; /** why a seam of one's own cannot be cut into a garment's pattern. Nothing if it can. */ lays(g: Garment, seam: B.Seam): string | undefined; /** a blank sheet, as the notebook keeps its pixels */ blank(): unknown; /** whether anything is drawn on a sheet's pixels */ drawnOn(ink: unknown): boolean }
/** A change that was not made, in words a person or an assistant can read. */
export class Refused extends Error {}

type Book = B.Book<unknown>
type Garment = B.Garment<unknown>
interface Need { is: 'text' | 'number' | 'yes-no'; says: string; one?: readonly string[]; may?: true }
interface Spec { says: string; needs: Record<string, Need>; run: (b: Book, x: Record<string, never>, w: World, by: Who) => Book }

const no = (why: string): never => { throw new Refused(why) }
const garment = (b: Book, id: string) => b.garments.find((g) => g.id === id) ?? no(`There is no garment ${id}. The outline lists them.`)
const cutOf = (g: Garment) => g.cut ?? no(`${g.name} has no pattern. Cut one first.`)
const GARMENT: Need = { is: 'text', says: 'the id of the garment' }
const OUTFIT: Need = { is: 'text', says: 'the id of the outfit. Left out: the outfit the garment was traced in', may: true }
/** the outfit a command means: the one it names, or the one its garment was traced in */
const outfit = (b: Book, g: Garment, id?: string) => (id ? b.outfits.find((o) => o.id === id) : B.outfitOf(b, g.sheet)) ?? no(id ? `There is no outfit ${id}. The outline lists them.` : `${g.name} has no outfit of its own. Name one.`)
const OFF = 'That is off the page: x is within 0.9 of the middle and y between 0 and 2.'
const LINE: Need = { is: 'text', says: 'the points of the line as "x,y x,y": metres from the middle of the body as seen from that side, and metres above the floor' }
/** a line written as "x,y x,y" */
const points = (text: unknown): Pt[] => { const l = String(text).trim().split(/\s+/).map((p): Pt => { const [x, y] = p.split(',').map(Number); return [x, y] }); return l.length < 2 || l.length > 400 || l.some((p) => !p.every(Number.isFinite) || Math.abs(p[0]) > 0.9 || p[1] < 0 || p[1] > 2) ? no('A line is two or more points on the page, written "x,y x,y": x within 0.9 of the middle and y between 0 and 2.') : l }
const FRONT = 'Pins go in and come out from the front. From behind, the edge hangs on the front’s pins.', WHERES = ['neck', 'hem', 'sleeve'] as const satisfies readonly Where[], HALF: Need = { is: 'text', says: 'which half the pin is on', one: ['right', 'left'] }, PIN: Need = { is: 'text', says: 'the id of the pin' }
const EDGE: Record<'on' | 'try' | 'side', Need> = { on: { is: 'text', says: 'the pattern, or a tracing', one: ['pattern', 'tracing'] }, try: { is: 'text', says: 'with a tracing: its id. Left out: the newest', may: true }, side: { is: 'text', says: 'the side looked at', one: ['front', 'back'] } }
/** The edge a command means, and how a new one is put in its place: a pattern must still fit. */
const edgeOf = (b: Book, x: Record<string, never>, w: World) => { const g = garment(b, x.garment), t = x.try ? (g.tries.find((q) => q.id === x.try) ?? no(`${g.name} has no tracing ${x.try}.`)) : g.tries.at(-1)!, cut = x.on === 'pattern'
  return { g, was: cut ? cutOf(g).edge : t.edge, put: (edge: Edge): Book => { if (!cut) return B.editTry(b, g.id, t.id, { edge }); const next = B.edit(b, g.id, { cut: { ...g.cut!, edge } }); return w.fits(garment(next, g.id)) ? next : no('No pattern fits that shape. Try a simpler edge.') } } }
const MADE: Record<string, Need> = {
  cloth: { is: 'text', says: 'how it falls and how its surface looks', one: CLOTHS.map((c) => c.id), may: true },
  colour: { is: 'text', says: 'the dye, as #rrggbb', may: true },
  print: { is: 'text', says: `what is printed on it: ${PRINTS.map((p) => p.id).join(', ')}, or the id of a print of the notebook’s own`, may: true },
}
const made = (b: Book, x: PieceMade): PieceMade => {
  if (x.print && ![...PRINTS, ...(b.prints ?? [])].some((p) => p.id === x.print)) no(`There is no print ${x.print}. There are: ${[...PRINTS, ...(b.prints ?? [])].map((p) => p.id).join(', ')}.`)
  const m: PieceMade = { ...(x.cloth && { cloth: x.cloth }), ...(x.colour && { colour: x.colour.toLowerCase() }), ...(x.print && { print: x.print }) }
  if (!Object.keys(m).length) no('Say at least one of cloth, colour and print.'); if (m.colour && !/^#[0-9a-f]{6}$/.test(m.colour)) no('A colour is written #rrggbb.'); return m
}
/** the name a piece and its twin share, if the pattern has such a piece */
const piece = (g: Garment, key: string, w: World) => { cutOf(g); const all = w.pieces(g).map((p) => p.key); return all.some((k) => namesOfPiece(k).includes(key)) ? key : no(`${g.name} has no piece ${key}. It has ${[...new Set(all.map(twins))].join(', ')}.`) }

const NOTE: Need = { is: 'text', says: 'the id of the note' }, WORDS: Need = { is: 'text', says: 'what it says, in plain words' }
const words = (v: unknown) => { const t = String(v).trim(); return !t ? no('A note has at least one word.') : t.length > 4000 ? no('A note has at most 4000 letters. Write a second one.') : t }
const note = (b: Book, id: string) => b.notes?.find((n) => n.id === id) ?? no(`There is no note ${id}.`)
/** nobody's words are put in another's mouth */
const own = (b: Book, id: string, by: Who) => { const n = note(b, id); return (n.by ?? 'you') === by ? n : no(by === 'assistant' ? 'The person wrote that note. Answer it, or write one of your own.' : 'The assistant wrote that note. Answer it, or write one of your own.') }

const PRINT: Need = { is: 'text', says: 'the id of the print' }, TIMES: Need = { is: 'number', says: 'how many repeats go across 40 cm of cloth, 1 to 16. 1 is a repeat of 40 cm, 8 one of 5 cm' }
const MARKS: Need = { is: 'text', says: 'what is drawn in the repeat, as a JSON list, the lowest first. A place is x to the right and y down, 0 to 100, and what runs over an edge comes in again at the other side. Each mark is {"shape":"dot","r":8,"at":[[50,50]],"fill":"light"}, {"shape":"box","w":20,"h":100,"at":[[0,0]],"fill":"dark"} or {"shape":"path","d":"M0 50 C25 20 25 20 50 50 C75 80 75 80 100 50","line":"#2b6cb0","width":4}. "at" is every place it lies in; a path may leave it out. A mark has a fill, a line with a width, or both. A colour is dark or light, a shade or a tint of the dye, or #rrggbb' }
const PLACED: Need = { is: 'text', says: 'the id of the print where it lies on the garment. The read of a garment lists them' }
const PLACE: Record<'side' | 'x' | 'y' | 'wide' | 'turn' | 'row', Need> = { side: { is: 'text', says: 'front, back, or round: one after another all the way round, along the cloth, on the body and on each sleeve or leg at that height, as many as there is room for in whole ones. Left out: the front', one: SIDES, may: true }, x: { is: 'number', says: 'its middle: metres from the middle of the body, as seen from that side', may: true }, y: { is: 'number', says: 'its middle: metres above the floor', may: true }, wide: { is: 'number', says: `how wide one of them is, in metres, ${NARROWEST} to ${WIDEST}. It is as high as it is wide`, may: true }, turn: { is: 'number', says: 'degrees clockwise. Left out: straight', may: true }, row: { is: 'number', says: `how many lie side by side, 1 to ${LONGEST_ROW}: a row right across makes a border. Not for round, which fills the whole way by itself`, may: true } }
const placedOn = (g: Garment, id: string) => g.placed?.find((p) => p.id === id) ?? no(`${g.name} has no print ${id} put on once.${g.placed ? ` It has ${g.placed.map((p) => p.id).join(', ')}.` : ''}`)
/** a print where a command puts it, if it touches the garment there */
const laid = <P extends Placed>(w: World, g: Garment, was: P, x: { side?: Placed['side']; x?: number; y?: number; wide?: number; turn?: number; row?: number }): P => {
  const { turn: t, row: r, ...rest } = was, turn = (x.turn ?? t ?? 0) % 360, round = (x.side ?? was.side) === 'round', row = round ? 1 : (x.row ?? r ?? 1), p = { ...rest, side: x.side ?? was.side, at: [x.x ?? was.at[0], x.y ?? was.at[1]] as Pt, wide: x.wide ?? was.wide, ...(turn && { turn }), ...(row > 1 && { row }) } as P
  if (Math.abs(p.at[0]) > 0.9 || p.at[1] < 0 || p.at[1] > 2) no(OFF); if (p.wide < NARROWEST || p.wide > WIDEST) no(`One of them is ${NARROWEST} to ${WIDEST} metres wide.`); if (!Number.isInteger(row) || row < 1 || row > LONGEST_ROW) no(`In a row lie 1 to ${LONGEST_ROW}, in whole numbers.`)
  const e = cutOf(g).edge, back = p.side === 'back', l = [...(back ? backOf(e) : frontOf(e)), ...(w.reach?.(g) ?? [])].map(([a, b]): Pt => [back ? -a : a, b]), f = frameOf(p), beside = ([0, 1] as const).some((i) => { const [a, b] = [l, f].map((k) => k.map((q) => q[i])); return Math.max(...b) < Math.min(...a) || Math.min(...b) > Math.max(...a) }); if (beside) { const [x, y] = ([0, 1] as const).map((i) => l.map((q) => q[i])), m = (v: number) => v.toFixed(2); no(`That is beside ${g.name}. It has to touch the cloth, which lies from ${m(Math.min(...x))} to ${m(Math.max(...x))} across and from ${m(Math.min(...y))} to ${m(Math.max(...y))} up.`) }; return p
}
const ownPrint = (b: Book, id: string) => b.prints?.find((p) => p.id === id) ?? no(PRINTS.some((p) => p.id === id) ? 'That print belongs to the library and stays as it is. Make a new one like it.' : `There is no print ${id}. The outline lists them.`)
const named = (v: unknown) => String(v).trim().slice(0, 40) || no('A name has at least one letter.')
const drawn = (times: unknown, marks: unknown) => { let l: unknown; try { l = JSON.parse(String(marks)) } catch { no('The marks are not a JSON list.') } const p = readPrint({ times, marks: l }, (why) => no(why.charAt(0).toUpperCase() + why.slice(1))); return p.marks.length ? p : no('A print has at least one mark.') }

export const COMMANDS: Record<string, Spec> = {
  dress: { says: 'Make a whole garment of another cloth, dye or print. Pieces that have their own keep it.', needs: { garment: GARMENT, ...MADE },
    run: (b, x) => { const g = garment(b, x.garment); return B.edit(b, g.id, { made: { ...g.made, ...made(b, x) } }) } },
  dress_piece: { says: 'Give one piece of a pattern a cloth, dye or print of its own. A key without .l or .r is the piece and its twin.', needs: { garment: GARMENT, piece: { is: 'text', says: 'the key of the piece' }, ...MADE },
    run: (b, x, w) => { const g = garment(b, x.garment); return B.dressPiece(b, g.id, piece(g, x.piece, w), made(b, x)) } },
  piece_as_garment: { says: 'Take away what a piece has of its own, so that it is made as its garment again.', needs: { garment: GARMENT, piece: { is: 'text', says: 'the key of the piece' } },
    run: (b, x, w) => { const g = garment(b, x.garment); return B.dressPiece(b, g.id, piece(g, x.piece, w)) } },
  wear: { says: 'Put a garment on the figure of an outfit, or take it off. Any outfit may wear any garment that has a pattern: it is the same garment in each.', needs: { garment: GARMENT, on: { is: 'yes-no', says: 'true to put it on, false to take it off' }, outfit: OUTFIT },
    run: (b, x) => { const g = garment(b, x.garment); cutOf(g); return B.wear(b, outfit(b, g, x.outfit).id, g.id, x.on) } },
  layer: { says: 'Say what a worn garment goes over and under, in one outfit.', needs: { garment: GARMENT, to: { is: 'number', says: 'its place among what is worn, counted from the outermost: 0 is on top' }, outfit: OUTFIT },
    run: (b, x) => { const g = garment(b, x.garment), in_ = outfit(b, g, x.outfit), o = B.worn(b, in_.id).toReversed(), from = o.indexOf(g); if (from < 0) no(`${in_.name} does not wear ${g.name}.`); if (!Number.isInteger(x.to) || x.to < 0 || x.to >= o.length) no(`${in_.name} wears ${o.length}: a place is 0 to ${o.length - 1}.`); return B.relayer(b, in_.id, from, x.to) } },
  new_outfit: { says: 'Begin an outfit with no sketch, to dress from garments that are already cut.', needs: { name: { is: 'text', says: 'what to call it', may: true } },
    run: (b, x) => B.addOutfit(b, x.name === undefined ? undefined : String(x.name).trim().slice(0, 40)).book },
  name_outfit: { says: 'Call an outfit something else.', needs: { outfit: { is: 'text', says: 'the id of the outfit' }, name: { is: 'text', says: 'the new name' } },
    run: (b, x) => { const o = b.outfits.find((o) => o.id === x.outfit) ?? no(`There is no outfit ${x.outfit}. The outline lists them.`), name = String(x.name).trim().slice(0, 40); if (!name) no('A name has at least one letter.'); return B.nameOutfit(b, o.id, name) } },
  sleeves: { says: 'Say whether a pattern has sleeves, or leave it to the drawing.', needs: { garment: GARMENT, sleeves: { is: 'text', says: 'drawn: cloth drawn down an arm is a sleeve', one: ['drawn', 'yes', 'no'] } },
    run: (b, x, w) => { const g = garment(b, x.garment), cut = { ...cutOf(g), sleeves: x.sleeves === 'drawn' ? undefined : x.sleeves === 'yes' }; if (HUNG.includes(g.kind)) no(`${kindSaid(g.kind).many} have no sleeves.`); if (!w.fits({ ...g, cut })) no('No pattern fits that.'); return B.edit(b, g.id, { cut }) } },
  cut_pattern: { says: 'Cut a garment’s pattern from one of its tracings. The pattern before it is kept, and its cloth, dye and print come along.', needs: { garment: GARMENT, try: { is: 'text', says: 'the id of the tracing; left out, the newest', may: true } },
    run: (b, x, w) => { const g = garment(b, x.garment), t = x.try ? (g.tries.find((t) => t.id === x.try) ?? no(`${g.name} has no tracing ${x.try}.`)) : g.tries.at(-1)!, next = B.cutPattern(b, g.id, t.id); if (!w.fits(garment(next, g.id))) no('No pattern fits this shape yet. Try a simpler edge.'); return next } },
  move_pin: { says: 'Move one pin of a garment’s edge. The thread comes along as far as the next pins, and its twin on the other half moves with it, unless it was let go (pin_alone).', needs: { garment: GARMENT, ...EDGE, half: HALF, pin: PIN, x: { is: 'number', says: 'metres from the middle of the body, as seen from that side' }, y: { is: 'number', says: 'metres above the floor' } },
    run: (b, x, w) => {
      const e = edgeOf(b, x, w), back = x.side === 'back', pin = pinsOf(e.was, back).find((p) => p.id === x.pin && p.half === x.half) ?? no(`There is no pin ${x.pin} on that half. Read the garment for its pins.`)
      if (!pin.free) no('From behind, that pin is sewn to the front.'); if (Math.abs(x.x) > 0.9 || x.y < 0 || x.y > 2) no(OFF)
      return e.put(movePin(e.was, x.half, x.pin, [x.x, x.y], back))
    } },
  add_pin: { says: 'Put a pin in a garment’s edge, on the thread. The thread keeps its shape, and the pin can then be moved. From the front only.', needs: { garment: GARMENT, ...EDGE, x: { is: 'number', says: 'metres from the middle of the body' }, y: { is: 'number', says: 'metres above the floor' } },
    run: (b, x, w) => { const e = edgeOf(b, x, w); if (x.side === 'back') no(FRONT); return e.put(addPin(e.was, [x.x, x.y]) ?? no('A pin goes in on the thread, away from the pins already there.')) } },
  take_pin: { says: 'Take a pin out of a garment’s edge. The thread closes smoothly over the gap. The two pins on the middle line stay.', needs: { garment: GARMENT, ...EDGE, half: HALF, pin: PIN },
    run: (b, x, w) => { const e = edgeOf(b, x, w); if (x.side === 'back') no(FRONT); return e.put(takePin(e.was, x.half, x.pin) ?? no('That pin stays: the pins on the middle line hold the edge together, and an edge needs a few pins to keep a shape.')) } },
  pin_corner: { says: 'Say whether the thread turns a corner at a pin, or runs smoothly through it.', needs: { garment: GARMENT, ...EDGE, half: HALF, pin: PIN, corner: { is: 'yes-no', says: 'true: a corner. false: smooth' } },
    run: (b, x, w) => { const e = edgeOf(b, x, w); if (x.side === 'back') no(FRONT); return e.put(pinCorner(e.was, x.half, x.pin, !!x.corner) ?? no(`There is no pin ${x.pin} on that half. Read the garment for its pins.`)) } },
  pin_alone: { says: 'Let one pin of a garment’s edge go from its twin on the other half, so that it moves alone while the rest still move as pairs: one shoulder dropped, one side of a hem longer. Or bring it back: it goes to where its twin is, and they move as a pair again.', needs: { garment: GARMENT, ...EDGE, half: HALF, pin: PIN, alone: { is: 'yes-no', says: 'true: it goes its own way. false: back to its twin' } },
    run: (b, x, w) => { const e = edgeOf(b, x, w); if (x.side === 'back') no(FRONT); if (x.pin === 'mid' || x.pin === 'low') no('A pin on the middle line belongs to both sides.'); if (!e.was[x.half as 'right' | 'left'].pins.some((p) => p.id === x.pin)) no(`There is no pin ${x.pin} on that half. Read the garment for its pins.`); return e.put((x.alone ? letGo : bringBack)(e.was, x.half, x.pin) ?? no('That pin has no twin on the other half.')) } },
  put_shape: { says: 'Put a shape from the library on a garment’s edge: a neckline or a hem. It fits itself to the garment, on both sides, and its pins can then be moved like any others. Which libraries a garment has depends on what kind it is.', needs: { garment: GARMENT, on: EDGE.on, try: EDGE.try, where: { is: 'text', says: 'which stretch of the edge, or the sleeves', one: WHERES }, shape: { is: 'text', says: 'the id of the shape: ' + WHERES.map((w) => `${w}: ${shelf(w).shapes.map((x) => x.id).join(', ')}`).join('. ') + '. For sleeves, drawn: as the drawing has them' } },
    run: (b, x, w) => {
      const where = x.where as Where, lib = shelf(where), g = garment(b, x.garment), known = () => lib.shapes.find((q) => q.id === x.shape) ?? no(`There is no ${lib.one} called ${x.shape}. The ${lib.name.toLowerCase()} are: ${lib.shapes.map((q) => q.id).join(', ')}.`)
      if (!(kindSaid(g.kind).shapes as readonly Where[]).includes(where)) no(`${kindSaid(g.kind).a} has no ${lib.one} to shape.`)
      if (where === 'edge') return no('A hem is cut with edge_hem.')
      if (where !== 'sleeve') { const e = edgeOf(b, x, w); return e.put(putShape(e.was, where, SHAPES[where].shapes.find((q) => q.id === known().id)!)) }
      if (x.on !== 'pattern') no('Sleeves are chosen on the pattern. Cut the pattern first.')
      const { sleeve: _, ...was } = cutOf(g), cut = x.shape === 'drawn' ? { ...was, sleeves: undefined } : { ...was, sleeve: known().id, sleeves: true }; if (!w.fits({ ...g, cut })) no('No pattern fits that sleeve on this garment.'); return B.edit(b, g.id, { cut })
    } },
  edge_hem: { says: 'Cut the hem of a pattern into teeth, scallops, waves or a shape of your own: one repeat, said again all along it. The tips reach down to the hem as it was drawn. Give an edge of the library, a line of your own, or only a new width or depth for the edge it has. The number of repeats is made whole, so a repeat may come out a little wider or narrower.', needs: { garment: GARMENT, edge: { is: 'text', says: `plain, or an edge of the library: ${EDGES.map((e) => e.id).join(', ')}. Left out: the edge it has`, may: true }, name: { is: 'text', says: 'what to call it, for an edge of your own', may: true }, wide: { is: 'number', says: 'how wide one repeat is, in metres of cloth: 0.015 to 0.4', may: true }, deep: { is: 'number', says: 'how deep it is cut, in metres of cloth: 0.005 to 0.2', may: true }, line: { is: 'text', says: 'one repeat as a JSON list of places [along, down], both 0 to 100, straight from each to the next: from 0 to 100 along and never back, 100 down at its deepest, ending as far down as it began. A sawtooth is [[0,0],[50,100],[100,0]]', may: true } },
    run: (b, x, w) => {
      const g = garment(b, x.garment), { edging: had, ...plain } = cutOf(g); if (!(kindSaid(g.kind).shapes as readonly Where[]).includes('edge')) no(`${kindSaid(g.kind).a} has no hem to cut.`)
      if (x.edge !== 'plain' && saidOf(g.kind, g.makings).hems === 'turned') no('Its hems are turned up, and a hem cut into a shape cannot be. Make the hem finish plain first.')
      if (x.edge === 'plain') return had ? B.edit(b, g.id, { cut: plain }) : b
      const lib = x.edge === undefined ? undefined : (EDGES.find((e) => e.id === x.edge) ?? no(`There is no edge called ${x.edge}. There are: plain, ${EDGES.map((e) => e.id).join(', ')}.`)), from = lib ?? had
      let line: unknown = from?.line; if (x.line !== undefined) try { line = JSON.parse(String(x.line)) } catch { no('The line is not a JSON list.') }
      if (!line) no('Its hem is plain. Give an edge of the library, or a line of your own.')
      const read = readEdging({ wide: x.wide ?? from?.wide ?? 0.05, deep: x.deep ?? from?.deep ?? 0.04, line }, (why) => no(why.charAt(0).toUpperCase() + why.slice(1))), edging: Edging = { name: x.name === undefined ? (x.line === undefined ? from!.name : 'An edge of its own') : named(x.name), ...read }
      const same = had && JSON.stringify([had.name, had.wide, had.deep, had.line]) === JSON.stringify([edging.name, edging.wide, edging.deep, edging.line]); if (same) return b
      const cut = { ...plain, edging }; if (!w.fits({ ...g, cut })) no('No pattern fits with a hem cut that deep.'); return B.edit(b, g.id, { cut })
    } },
  move_edge: { says: 'Move one edge of a cut piece on the flat piece: let a side seam out, take it in, give it a curve. What it is sewn to stays as it is, stays sewn to it, and the longer of the two is eased in; to change the width of a seam evenly, move both. Reading the garment lists the edges, how long each is and what it is sewn to. The neck and the hem are not among them: they follow the pattern’s own edge. What is given takes the place of an earlier move of that edge, and is counted from the piece as drafted.', needs: { garment: GARMENT, piece: { is: 'text', says: 'the key of the piece' }, edge: { is: 'text', says: 'the name of the edge on that piece, as reading the garment gives it' }, pins: { is: 'text', says: 'how far it is moved, as a JSON list of 1 to 8 places [along, x, y]: along from 0 at its one end to 1 at the other, x and y in metres on the flat piece, x to the right and y up, 0.1 at most. Between two places the change runs smoothly; beyond the first and the last it stays the same. Only the middle out by 1 cm is [[0,0,0],[0.5,0.01,0],[1,0,0]]. Left out: the edge goes back to where it was drafted', may: true }, both_sides: { is: 'yes-no', says: 'do the same, mirrored, on the other side of the body. Left out: yes', may: true } },
    run: (b, x, w) => {
      const g = garment(b, x.garment), { moves: had = [], ...plain } = cutOf(g), there = w.edges(g).edges, is = (p: string, e: string) => (m: { piece: string; edge: string }) => m.piece === p && m.edge === e, known = (p: string, e: string) => there.some(is(p, e)) || had.some(is(p, e)), piece = String(x.piece), edge = String(x.edge)
      if (!known(piece, edge)) { const on = there.filter((e) => e.piece === piece).map((e) => e.edge); no(on.length ? `${piece} has no edge ${edge} that can be moved. It has: ${on.join(', ')}.` : `${g.name} has no piece ${piece} with an edge that can be moved. Its pieces are: ${[...new Set(there.map((e) => e.piece))].join(', ')}.`) }
      let read: unknown = []; if (x.pins !== undefined) try { read = JSON.parse(String(x.pins)) } catch { no('The pins are not a JSON list.') }
      if (!Array.isArray(read) || (x.pins !== undefined && !read.length) || read.length > 8 || !read.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 1)) return no('Pins are 1 to 8 places [along, x, y], along from 0 to 1.')
      if (read.some((p) => Math.abs(p[1]) > FURTHEST || Math.abs(p[2]) > FURTHEST)) no('An edge is moved 0.1 m at most. For a larger change, move the pins of the pattern.')
      const pins = (read as number[][]).toSorted((p, q) => p[0] - q[0]).map(([at, right, up]) => ({ at, by: [right, up] as Pt })); if (pins.some((p, i) => i && p.at - pins[i - 1].at < 0.01)) no('Two pins lie on the same place.')
      const other = (k: string) => k.replace(/\.([lr])$/, (_, s) => (s === 'l' ? '.r' : '.l')), asked = [{ piece, edge, pins }], [p2, e2] = [other(piece), other(edge)]
      if (x.both_sides !== false && (p2 !== piece || e2 !== edge) && known(p2, e2)) asked.push({ piece: p2, edge: e2, pins: pins.map((p) => ({ at: p.at, by: [p.by[0] && -p.by[0], p.by[1]] })) })
      const still = pins.every((p) => !p.by[0] && !p.by[1]), left = had.filter((m) => !asked.some(is(m.piece, m.edge))), now = still ? [] : asked.map((m) => { const was = had.find(is(m.piece, m.edge)); return was && JSON.stringify(was.pins) === JSON.stringify(m.pins) ? was : m })
      if (left.length + now.length === had.length && now.every((m) => had.includes(m))) return b
      const moves = [...left, ...now].sort(B.byEdge), cut = moves.length ? { ...plain, moves } : plain, next = { ...g, cut }; if (!w.fits(next)) no('No pattern can be sewn with that edge there.')
      const { unmoved } = w.edges(next); for (const m of now) { const why = unmoved[`${m.piece}/${m.edge}`]; if (why) no(why) }
      return B.edit(b, g.id, { cut })
    } },
  redraw_edge: { says: 'Draw a stretch of a garment’s edge again. The line starts and ends on the edge, and only the stretch between is replaced. From behind, only the top edge or the hem, right across.', needs: { garment: GARMENT, ...EDGE, line: LINE },
    run: (b, x, w) => { const e = edgeOf(b, x, w), back = x.side === 'back', edge = lay(e.was, even(points(x.line), 160).map(([px, py]): Pt => [back ? -px : px, py]), back) ?? no(back ? `From behind, draw the ${topOf(e.g.kind)} or the hem again, right across.` : 'Start and end on the thread, and that stretch is replaced.'); return e.put(edge) } },
  sides_alike: { says: 'Make the left of a garment’s edge the same as its right, or let the two go their own ways.', needs: { garment: GARMENT, on: EDGE.on, try: EDGE.try, alike: { is: 'yes-no', says: 'true: left becomes what right is. false: every pin can be changed alone. For one pin use pin_alone' } },
    run: (b, x, w) => { const e = edgeOf(b, x, w); if (!x.alike) return e.put(apart(e.was)); const { pairs: _, ...was } = e.was; return was.left === was.right ? b : e.put({ ...was, left: was.right }) } },
  measure: { says: 'Cut the pieces of a garment for other measurements than the figure’s: one measurement at a time. What the figure wears stays cut for the figure, and only the flat pieces change. The hips and the bust go along when the waist outgrows them. This is there to learn how a pattern follows a body, and to have one that fits somebody.', needs: { garment: GARMENT, measurement: { is: 'text', says: `which one: ${Object.entries(MEASURES).map(([k, m]) => `${k} (${m.says}, ${m.least} to ${m.most})`).join(', ')}. Left out: all of them, and they go back to the figure’s`, one: Object.keys(MEASURES), may: true }, metres: { is: 'number', says: 'how much, in metres. Left out: the figure’s own', may: true } },
    run: (b, x, w) => {
      const g = garment(b, x.garment), { measures: had, ...plain } = cutOf(g), k = x.measurement as Measure | undefined, fits = kindSaid(g.kind).measures; if (!k) { if (x.metres !== undefined) no('Say which measurement.'); return had ? B.edit(b, g.id, { cut: plain }) : b }
      if (!fits.includes(k)) no(fits.length ? `${kindSaid(g.kind).a} is cut by: ${fits.join(', ')}.` : `${kindSaid(g.kind).a} is not cut by measurements.`)
      const { [k]: was, ...rest } = had ?? {}, { least, most } = MEASURES[k], to = x.metres === undefined ? undefined : Math.round(Number(x.metres) * 200) / 200; if (to !== undefined && !(to >= least && to <= most)) no(`${MEASURES[k].name} goes from ${least} to ${most} m.`)
      const own = to === undefined || (!!w.sizes && Math.abs(to - w.sizes()[k]) < 0.0026), measures = own ? rest : { ...rest, [k]: to }; if (own ? was === undefined : was === to) return b
      const cut = Object.keys(measures).length ? { ...plain, measures } : plain, why = w.unsized?.({ ...g, cut }); if (why) no(why); return B.edit(b, g.id, { cut })
    } },
  pattern_before: { says: 'Swap a garment’s pattern with the one it had before it was last cut.', needs: { garment: GARMENT },
    run: (b, x) => { const g = garment(b, x.garment); if (!g.was) no(`${g.name} has no pattern before this one.`); return B.swapCut(b, g.id) } },
  make: { says: 'Say one of a garment’s standard elements: how it opens, its shaping, a slit. Each kind of garment has its own; the plain choice takes it back.', needs: { garment: GARMENT, making: { is: 'text', says: 'which element: ' + KINDS.filter((k) => k.makings.length).map((k) => `${k.id}: ${k.makings.map((m) => `${m.id} (${m.choices.map((c) => c.id).join(', ')})`).join('; ')}`).join('. ') }, choice: { is: 'text', says: 'the id of the choice' } },
    run: (b, x, w) => { const g = garment(b, x.garment), fits = makingsFor(g.kind), m = fits.find((q) => q.id === x.making) ?? no(fits.length ? `${kindSaid(g.kind).a} has no ${x.making}. It has: ${fits.map((q) => q.id).join(', ')}.` : `${kindSaid(g.kind).a} has nothing to say about it.`)
      if (!m.choices.some((c) => c.id === x.choice)) no(`${m.name} can be: ${m.choices.map((c) => c.id).join(', ')}.`)
      if (m.id === 'hems' && x.choice === 'turned' && g.cut?.edging) no(`Its hem is cut as ${g.cut.edging.name.toLowerCase()}, and that cannot be turned up. Cut it plain first.`)
      const { [m.id]: _, ...rest } = g.makings ?? {}, makings = x.choice === m.choices[0].id ? rest : { ...rest, [m.id]: x.choice }; const now = Object.keys(makings).length ? makings : undefined; if (!g.cut) return B.edit(b, g.id, { makings: now })
      const { makings: __, ...cut } = g.cut, next = { ...g, makings: now, cut: now ? { ...cut, makings: now } : cut }; if (!w.fits(next)) no('No pattern fits this garment made that way.'); const on = m.choices.find((c) => c.id === x.choice)!, at = on.piece?.edge ?? (on.patch && 'pocket'), why = at && w.edges(next).unsewn?.[at]; if (why) no(why); return B.edit(b, g.id, { makings: now, cut: next.cut }) } },
  call_it: { says: 'Say what kind of thing a garment is. Its pattern is cut as that kind.', needs: { garment: GARMENT, kind: { is: 'text', says: 'what it is', one: CUT } },
    run: (b, x, w) => { const g = garment(b, x.garment), next = B.setKind(b, g.id, x.kind); if (g.cut && !w.fits(garment(next, g.id))) no(`No pattern fits this shape as ${kindSaid(x.kind).a.toLowerCase()}.`); return next } },
  pose_sheet: { says: 'Stand the figure of a sketch another way. Only while nothing is drawn on it and nothing is traced from it: a drawing belongs to the pose it was drawn in.', needs: { sheet: { is: 'text', says: 'the id of the sketch' }, pose: { is: 'text', says: 'how it stands', one: POSES.map((p) => p.id) } },
    run: (b, x, w) => { const s = b.sheets.find((q) => q.id === x.sheet) ?? no(`There is no sketch ${x.sheet}. The outline lists them.`), p = POSES.find((q) => q.id === x.pose)!; if (samePose(p.pose, s.pose)) return b; if (b.garments.some((g) => g.sheet === s.id) || w.drawnOn(s.ink)) no('This sheet is drawn on already. Take a new sheet of paper for another pose.'); return B.poseSheet(b, s.id, p.pose) } },
  new_sketch: { says: 'A blank sheet of paper: one more sketch for an outfit, or with no outfit named the first sketch of a new one.', needs: { outfit: { is: 'text', says: 'the id of the outfit. Left out: a new outfit', may: true }, pose: { is: 'text', says: 'how its figure stands. Left out: straight', one: POSES.map((p) => p.id), may: true } },
    run: (b, x, w) => { if (x.outfit && !b.outfits.some((o) => o.id === x.outfit)) no(`There is no outfit ${x.outfit}. The outline lists them.`); return B.addSheet(b, w.blank(), w.blank(), POSES.find((p) => p.id === x.pose)?.pose, x.outfit).book } },
  new_try: { says: 'A new sheet of tracing paper over a garment’s tracing. The edge comes along, and the pencil marks stay behind.', needs: { garment: GARMENT, try: { is: 'text', says: 'the id of the tracing to lay it over. Left out: the newest', may: true } },
    run: (b, x, w) => { const g = garment(b, x.garment), t = x.try ? (g.tries.find((q) => q.id === x.try) ?? no(`${g.name} has no tracing ${x.try}.`)) : g.tries.at(-1)!; return B.addTry(b, g.id, t.id, w.blank(), w.blank()).book } },
  throw_away: { says: 'Throw a sketch, a tracing, a garment or an outfit into the basket. Nothing is lost: take_out puts it back where it was. A garment comes off every outfit that wears it, and an outfit takes its sketches along and leaves its garments.', needs: { what: { is: 'text', says: 'what kind of thing it is', one: B.THROWN }, id: { is: 'text', says: 'its id' } },
    run: (b, x) => { const next = B.throwAway(b, x.what, x.id); if (next === b) no(x.what === 'try' && b.garments.some((g) => g.tries.some((t) => t.id === x.id)) ? 'That is the garment’s only tracing. Throw the garment away instead.' : `There is no ${x.what === 'try' ? 'tracing' : x.what} ${x.id}. The outline lists them.`); return next } },
  take_out: { says: 'Take something out of the basket again: it is back where it was.', needs: { id: { is: 'text', says: 'the id of the thing, as the basket lists it' } },
    run: (b, x) => { if (!b.basket?.some((t) => t.id === x.id)) no(`The basket has no ${x.id}. The outline lists what is in it.`); const why = B.held(b, x.id); if (why) no(why); return B.takeOut(b, x.id) } },
  cut_seam: { says: 'Cut a seam of your own into a garment’s pattern: a line from edge to edge of the cloth, as seen from one side. The pieces it crosses are cut in two along it, and each part can have a cloth of its own. The edge of the garment does not move.', needs: { garment: GARMENT, side: { is: 'text', says: 'the side the line is drawn on', one: ['front', 'back'] }, line: LINE },
    run: (b, x, w) => { const g = garment(b, x.garment); cutOf(g); const line = points(x.line)
      const made = B.addSeam(b, g.id, x.side ?? 'front', line), why = w.lays(g, made.book.garments.find((q) => q.id === g.id)!.cut!.seams!.at(-1)!); if (why) no(why); return made.book } },
  take_out_seam: { says: 'Take a seam of your own out of a pattern again. The read of a garment lists its seams.', needs: { garment: GARMENT, seam: { is: 'text', says: 'the id of the seam' } },
    run: (b, x) => { const next = B.takeSeam(b, garment(b, x.garment).id, x.seam); if (next === b) no(`That pattern has no seam ${x.seam}.`); return next } },
  write_note: { says: 'Lay a note on an outfit, a sketch or a garment, or on one piece or one pin of a garment. This is also how you point at something: a note on a pin puts a ring round it, and a tap on the note takes the person there. Keep it to one thing, in a sentence or two.', needs: { on: { is: 'text', says: 'what it is laid on', one: ['outfit', 'sketch', 'garment'] }, id: { is: 'text', says: 'the id of that outfit, sketch or garment' }, text: WORDS, kind: { is: 'text', says: 'aim: what is wanted, only in the words of the person. question: something to be answered. decision: something settled, and why. Left out: a note', one: NOTE_KINDS, may: true }, piece: { is: 'text', says: 'on one piece of a garment’s pattern: its key', may: true }, pin: { ...PIN, says: 'on one pin of a garment’s edge: its id', may: true }, half: { ...HALF, says: 'with a pin: which half it is on', may: true }, side: { is: 'text', says: 'with a pin: the side it is seen from. Left out: the front', one: ['front', 'back'], may: true } },
    run: (b, x, w) => {
      const what = x.on as About['what'], text = words(x.text), about: About = { what, id: x.id }
      if (what === 'garment') {
        const g = garment(b, x.id); if (x.piece && x.pin) no('A note is on a piece or on a pin, not both.'); if (x.piece) about.piece = twins(piece(g, x.piece, w))
        if (x.pin) { const side = x.side ?? 'front', half = x.half ?? no('Say which half the pin is on: right or left.'); if (![g.cut?.edge, ...g.tries.map((t) => t.edge)].some((e) => e && pinsOf(e, side === 'back').some((p) => p.id === x.pin && p.half === half))) no(`There is no pin ${x.pin} on that half. Read the garment for its pins.`); about.pin = { half, id: x.pin, side } }
      } else { if (x.piece || x.pin) no('Only a garment has pieces and pins.'); if (!(what === 'outfit' ? b.outfits : b.sheets).some((q) => q.id === x.id)) no(`There is no ${what} ${x.id}. The outline lists them.`) }
      return addNote(b, B.newId(), about, text, { kind: x.kind })
    } },
  answer_note: { says: 'Answer a note. The answer stays under it.', needs: { note: NOTE, text: WORDS },
    run: (b, x) => { const n = note(b, x.note), top = n.to ? note(b, n.to) : n; return addNote(b, B.newId(), top.about, words(x.text), { to: top.id }) } },
  change_note: { says: 'Write a note of your own again. Nobody changes the words of another.', needs: { note: NOTE, text: WORDS },
    run: (b, x, _, by) => changeNote(b, own(b, x.note, by).id, { text: words(x.text) }) },
  call_note: { says: 'Say what a note turned out to be. An assistant says it of its own notes only.', needs: { note: NOTE, kind: { is: 'text', says: 'plain: only a note. aim: what is wanted. question: something to be answered. decision: something settled', one: ['plain', ...NOTE_KINDS] } },
    run: (b, x, _, by) => { const n = by === 'you' ? note(b, x.note) : own(b, x.note, by); if (n.to) no('An answer is an answer.'); return changeNote(b, n.id, { kind: x.kind as NoteKind | 'plain' }) } },
  take_out_note: { says: 'Take a note away, with the answers to it. An assistant takes away its own notes only.', needs: { note: NOTE },
    run: (b, x, _, by) => { const n = by === 'you' ? note(b, x.note) : own(b, x.note, by); if (by === 'assistant' && b.notes!.some((q) => q.to === n.id && q.by !== 'assistant')) no('The person has answered that note, so it stays.'); return takeNote(b, n.id) } },
  new_print: { says: 'Make a print of the notebook’s own: one square repeat, drawn with flat shapes and lines. Any garment or piece can then be printed with it, by its id. read_print shows how an existing one is drawn.', needs: { name: { is: 'text', says: 'what to call it' }, times: TIMES, marks: MARKS },
    run: (b, x) => B.addPrint(b, { id: B.newId(), name: named(x.name), ...drawn(x.times, x.marks) }) },
  change_print: { says: 'Change a print of the notebook’s own: its name, how large it is, or what is drawn. Everything printed with it changes too.', needs: { print: PRINT, name: { is: 'text', says: 'its new name', may: true }, times: { ...TIMES, may: true }, marks: { ...MARKS, may: true } },
    run: (b, x) => { const p = ownPrint(b, x.print); return B.changePrint(b, p.id, { ...(x.name !== undefined && { name: named(x.name) }), ...((x.times !== undefined || x.marks !== undefined) && drawn(x.times ?? p.times, x.marks ?? JSON.stringify(p.marks))) }) } },
  take_out_print: { says: 'Take a print of the notebook’s own away. Only one that nothing is printed with.', needs: { print: PRINT },
    run: (b, x) => { const p = ownPrint(b, x.print), on = B.printedWith(b, p.id); if (on.length) no(`${p.name} is printed on ${on.join(', ')}. Give ${on.length > 1 ? 'them' : 'it'} another print first, or take it off.`); return B.takePrint(b, p.id) } },
  place_print: { says: 'Put a print on a garment once, or some in a row, at a place and a size: a flame at the hem, a flower on the chest. On a sleeve from the library its place is where the arm hangs. It runs on over the seams, so never cut a seam to place a picture. The square of the print, 0 to 100, is the picture. It lies over the cloth and its print, and stays where it is when the pattern changes.', needs: { garment: GARMENT, print: { is: 'text', says: 'the id of the print: one of the library’s or of the notebook’s own' }, ...PLACE },
    run: (b, x, w) => { const g = garment(b, x.garment), e = cutOf(g).edge, l = [...frontOf(e), ...backOf(e)], [xs, ys] = [0, 1].map((i) => l.map((p) => p[i])), all = g.placed ?? []; if (all.length >= MOST_PLACED) no(`${g.name} has ${MOST_PLACED} of them, and that is the most.`)
      const p = [...PRINTS, ...(b.prints ?? [])].find((q) => q.id === x.print) ?? no(`There is no print ${x.print}. The outline lists them.`); if (!p.marks.length) no('Nothing is drawn in that print.')
      return B.setPlaced(b, g.id, [...all, laid(w, g, { id: B.newId(), print: p.id, side: 'front', at: [0, Math.round((Math.max(...ys) * 0.4 + Math.min(...ys) * 0.6) * 1000) / 1000], wide: Math.max(NARROWEST, Math.min(0.2, Math.round((Math.max(...xs) - Math.min(...xs)) * 40) / 100)) }, x)]) } },
  move_print: { says: 'Move a print that was put on once, or make it larger, turn it, or lay more side by side. What is left out stays as it is.', needs: { garment: GARMENT, placed: PLACED, ...PLACE },
    run: (b, x, w) => { const g = garment(b, x.garment), p = placedOn(g, x.placed); cutOf(g); return B.setPlaced(b, g.id, g.placed!.map((q) => (q === p ? laid(w, g, p, x) : q))) } },
  take_off_print: { says: 'Take a print that was put on once off a garment again. The print itself stays in the notebook.', needs: { garment: GARMENT, placed: PLACED },
    run: (b, x) => { const g = garment(b, x.garment), p = placedOn(g, x.placed); return B.setPlaced(b, g.id, g.placed!.filter((q) => q !== p)) } },
  rename: { says: 'Give a garment another name.', needs: { garment: GARMENT, name: { is: 'text', says: 'its new name' } },
    run: (b, x) => { const name = String(x.name).trim().slice(0, 40); if (!name) no('A name has at least one letter.'); return B.edit(b, garment(b, x.garment).id, { name }) } },
}

/** Do what a command says, or refuse it in words. The book that comes back is a new one; the one given is as it was. */
export function apply<I>(b: B.Book<I>, c: Command, w: World, /** who asks: a note is only written again by the one who wrote it */ by: Who = 'you'): B.Book<I> {
  const spec = Object.hasOwn(COMMANDS, c.do) ? COMMANDS[c.do] : no(`There is no command ${c.do}. There are: ${Object.keys(COMMANDS).join(', ')}.`), { do: _, ...given } = c
  for (const k of Object.keys(given)) if (!Object.hasOwn(spec.needs, k)) no(`${c.do} takes no ${k}. It takes ${Object.keys(spec.needs).join(', ')}.`)
  for (const [k, n] of Object.entries(spec.needs)) {
    const v = given[k]; if (v === undefined || v === null) { if (n.may) { delete given[k]; continue } no(`${c.do} needs ${k}: ${n.says}.`) }
    if (typeof v !== (n.is === 'text' ? 'string' : n.is === 'number' ? 'number' : 'boolean') || (typeof v === 'number' && !Number.isFinite(v))) no(`${k} is ${n.is === 'text' ? 'text' : n.is === 'number' ? 'a number' : 'true or false'}: ${n.says}.`)
    if (n.one && !n.one.includes(v as string)) no(`${k} is one of ${n.one.join(', ')}.`)
  }
  const next = spec.run(b as Book, given as Record<string, never>, w, by); return (alike(b as Book, next) ? b : next) as B.Book<I>
}
/** A command that leaves every garment, outfit, note and print as it was has changed nothing, and gives the same book back. Pixels are not looked at: no command changes them. */
const alike = (a: Book, b: Book) => a === b || ((['notes', 'prints'] as const).every((k) => a[k] === b[k] || JSON.stringify(a[k]) === JSON.stringify(b[k])) && (a.basket?.length ?? 0) === (b.basket?.length ?? 0) && a.sheets.length === b.sheets.length && a.sheets.every((s, i) => s === b.sheets[i] || (s.id === b.sheets[i].id && s.ink === b.sheets[i].ink && s.lines === b.sheets[i].lines && samePose(s.pose, b.sheets[i].pose))) && (a.outfits === b.outfits || JSON.stringify(a.outfits) === JSON.stringify(b.outfits)) && a.garments.length === b.garments.length && a.garments.every((g, i) => g === b.garments[i] || shape(g) === shape(b.garments[i])))
/** a garment as written, and whether each of its edges has its two sides alike, which writing does not show */
const shape = (g: Garment) => JSON.stringify(g, (k, v) => (k === 'ink' ? undefined : v)) + [...g.tries.map((t) => t.edge), g.cut?.edge, g.was?.edge].map((e) => +(e?.left === e?.right)).join('')

const cloths = (g: Garment) => Object.entries(g.pieces ?? {}).filter(([, m]) => m.cloth).map(([k, m]) => `${k}:${m.cloth}`).sort().join()
/** whether two patterns are worn alike: the figure's is cut for the figure, whatever its pieces are cut for */
const sameWorn = (a?: B.Cut, b?: B.Cut) => a === b || (!!a && !!b && ([...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof B.Cut)[]).every((k) => k === 'measures' || a[k] === b[k]))
/** Whether a change could move cloth on the figure: a new shape, another cloth, another order. A dye or a print only changes how it looks. */
export const moves = (was: Book, now: Book) => now.garments.length !== was.garments.length || now.garments.some((g, i) => { const o = was.garments[i]; return g !== o && (g.id !== o.id || !sameWorn(g.cut, o.cut) || g.made.cloth !== o.made.cloth || cloths(g) !== cloths(o)) }) || (now.outfits !== was.outfits && now.outfits.map((o) => o.wears.join()).join('|') !== was.outfits.map((o) => o.wears.join()).join('|'))

/** Every command as a form to fill in, in the words of JSON Schema: what an assistant is shown. */
export const forms = () => Object.entries(COMMANDS).map(([name, s]) => ({ name, description: s.says, inputSchema: { type: 'object' as const, additionalProperties: false,
  properties: Object.fromEntries(Object.entries(s.needs).map(([k, n]) => [k, { type: n.is === 'text' ? 'string' : n.is === 'number' ? 'number' : 'boolean', description: n.says, ...(n.one && { enum: [...n.one] }) }])),
  required: Object.entries(s.needs).filter(([, n]) => !n.may).map(([k]) => k) } }))
