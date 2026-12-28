import * as B from './book.ts'
import { CLOTHS, PRINTS, twins, type PieceMade } from './cloth.ts'
import { movePin, pinsOf } from './edge.ts'
import { HUNG } from './kind.ts'

/**
 * A change to the notebook as plain data: what to do, to which garment, with what. Whoever asks (you at the screen, or an
 * assistant with no screen at all) asks the same way, and it is checked and done in this one place. A change that carries
 * pixels, such as a pen stroke, is not a command: it is yours alone.
 */
export interface Command { do: string; [key: string]: unknown }
export type Who = 'you' | 'assistant'
/** What a command cannot work out from the book: what a garment's pattern is cut into, and whether a pattern can be cut for it at all. */
export interface World { pieces(g: Garment): { key: string; name: string; /** its size as cut, in metres */ wide?: number; tall?: number }[]; fits(g: Garment): boolean; /** why a seam of one's own cannot be cut into a garment's pattern. Nothing if it can. */ lays(g: Garment, seam: B.Seam): string | undefined }
/** A change that was not made, in words a person or an assistant can read. */
export class Refused extends Error {}

type Book = B.Book<unknown>
type Garment = B.Garment<unknown>
interface Need { is: 'text' | 'number' | 'yes-no'; says: string; one?: readonly string[]; may?: true }
interface Spec { says: string; needs: Record<string, Need>; run: (b: Book, x: Record<string, never>, w: World) => Book }

const no = (why: string): never => { throw new Refused(why) }
const garment = (b: Book, id: string) => b.garments.find((g) => g.id === id) ?? no(`There is no garment ${id}. The outline lists them.`)
const cutOf = (g: Garment) => g.cut ?? no(`${g.name} has no pattern. Cut one first.`)
const GARMENT: Need = { is: 'text', says: 'the id of the garment' }
const OUTFIT: Need = { is: 'text', says: 'the id of the outfit. Left out: the outfit the garment was traced in', may: true }
/** the outfit a command means: the one it names, or the one its garment was traced in */
const outfit = (b: Book, g: Garment, id?: string) => (id ? b.outfits.find((o) => o.id === id) : B.outfitOf(b, g.sheet)) ?? no(id ? `There is no outfit ${id}. The outline lists them.` : `${g.name} has no outfit of its own. Name one.`)
const MADE: Record<string, Need> = {
  cloth: { is: 'text', says: 'how it falls and how its surface looks', one: CLOTHS.map((c) => c.id), may: true },
  colour: { is: 'text', says: 'the dye, as #rrggbb', may: true },
  print: { is: 'text', says: 'what is printed on it', one: PRINTS.map((p) => p.id), may: true },
}
const made = (x: PieceMade): PieceMade => {
  const m: PieceMade = { ...(x.cloth && { cloth: x.cloth }), ...(x.colour && { colour: x.colour.toLowerCase() }), ...(x.print && { print: x.print }) }
  if (!Object.keys(m).length) no('Say at least one of cloth, colour and print.'); if (m.colour && !/^#[0-9a-f]{6}$/.test(m.colour)) no('A colour is written #rrggbb.'); return m
}
/** the name a piece and its twin share, if the pattern has such a piece */
const piece = (g: Garment, key: string, w: World) => { cutOf(g); const all = w.pieces(g).map((p) => p.key); return all.includes(key) || all.some((k) => twins(k) === key) ? key : no(`${g.name} has no piece ${key}. It has ${[...new Set(all.map(twins))].join(', ')}.`) }

export const COMMANDS: Record<string, Spec> = {
  dress: { says: 'Make a whole garment of another cloth, dye or print. Pieces that have their own keep it.', needs: { garment: GARMENT, ...MADE },
    run: (b, x) => { const g = garment(b, x.garment); return B.edit(b, g.id, { made: { ...g.made, ...made(x) } }) } },
  dress_piece: { says: 'Give one piece of a pattern a cloth, dye or print of its own. A key without .l or .r is the piece and its twin.', needs: { garment: GARMENT, piece: { is: 'text', says: 'the key of the piece' }, ...MADE },
    run: (b, x, w) => { const g = garment(b, x.garment); return B.dressPiece(b, g.id, piece(g, x.piece, w), made(x)) } },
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
    run: (b, x, w) => { const g = garment(b, x.garment), cut = { ...cutOf(g), sleeves: x.sleeves === 'drawn' ? undefined : x.sleeves === 'yes' }; if (HUNG.includes(g.kind)) no(`A ${g.kind === 'skirt' ? 'skirt has' : 'pair of trousers has'} no sleeves.`); if (!w.fits({ ...g, cut })) no('No pattern fits that.'); return B.edit(b, g.id, { cut }) } },
  cut_pattern: { says: 'Cut a garment’s pattern from one of its tracings. The pattern before it is kept, and its cloth, dye and print come along.', needs: { garment: GARMENT, try: { is: 'text', says: 'the id of the tracing; left out, the newest', may: true } },
    run: (b, x, w) => { const g = garment(b, x.garment), t = x.try ? (g.tries.find((t) => t.id === x.try) ?? no(`${g.name} has no tracing ${x.try}.`)) : g.tries.at(-1)!, next = B.cutPattern(b, g.id, t.id); if (!w.fits(garment(next, g.id))) no('No pattern fits this shape yet. Try a simpler edge.'); return next } },
  move_pin: { says: 'Move one pin of a garment’s edge. The thread comes along as far as the next pins, and both sides move while they are alike.', needs: { garment: GARMENT, on: { is: 'text', says: 'the pattern, or the newest tracing', one: ['pattern', 'tracing'] }, side: { is: 'text', says: 'the side looked at', one: ['front', 'back'] }, half: { is: 'text', says: 'which half the pin is on', one: ['right', 'left'] }, pin: { is: 'text', says: 'the id of the pin' }, x: { is: 'number', says: 'metres from the middle of the body, as seen from that side' }, y: { is: 'number', says: 'metres above the floor' } },
    run: (b, x, w) => {
      const g = garment(b, x.garment), back = x.side === 'back', t = g.tries.at(-1)!, was = x.on === 'pattern' ? cutOf(g).edge : t.edge, pin = pinsOf(was, back).find((p) => p.id === x.pin && p.half === x.half) ?? no(`There is no pin ${x.pin} on that half. Read the garment for its pins.`)
      if (!pin.free) no('From behind, that pin is sewn to the front.'); if (Math.abs(x.x) > 0.9 || x.y < 0 || x.y > 2) no('That is off the page: x is within 0.9 of the middle and y between 0 and 2.')
      const edge = movePin(was, x.half, x.pin, [x.x, x.y], back), next = x.on === 'pattern' ? B.edit(b, g.id, { cut: { ...g.cut!, edge } }) : B.editTry(b, g.id, t.id, { edge })
      if (x.on === 'pattern' && !w.fits(garment(next, g.id))) no('No pattern fits that.'); return next
    } },
  throw_away: { says: 'Throw a sketch, a tracing, a garment or an outfit into the basket. Nothing is lost: take_out puts it back where it was. A garment comes off every outfit that wears it, and an outfit takes its sketches along and leaves its garments.', needs: { what: { is: 'text', says: 'what kind of thing it is', one: ['sketch', 'try', 'garment', 'outfit'] }, id: { is: 'text', says: 'its id' } },
    run: (b, x) => { const next = B.throwAway(b, x.what, x.id); if (next === b) no(x.what === 'try' && b.garments.some((g) => g.tries.some((t) => t.id === x.id)) ? 'That is the garment’s only tracing. Throw the garment away instead.' : `There is no ${x.what === 'try' ? 'tracing' : x.what} ${x.id}. The outline lists them.`); return next } },
  take_out: { says: 'Take something out of the basket again: it is back where it was.', needs: { id: { is: 'text', says: 'the id of the thing, as the basket lists it' } },
    run: (b, x) => { if (!b.basket?.some((t) => t.id === x.id)) no(`The basket has no ${x.id}. The outline lists what is in it.`); const why = B.held(b, x.id); if (why) no(why); return B.takeOut(b, x.id) } },
  cut_seam: { says: 'Cut a seam of your own into a garment’s pattern: a line from edge to edge of the cloth, as seen from one side. The pieces it crosses are cut in two along it, and each part can have a cloth of its own. The edge of the garment does not move.', needs: { garment: GARMENT, side: { is: 'text', says: 'the side the line is drawn on', one: ['front', 'back'] }, line: { is: 'text', says: 'the points of the line as "x,y x,y": metres from the middle of the body as seen from that side, and metres above the floor' } },
    run: (b, x, w) => { const g = garment(b, x.garment); cutOf(g); const line = String(x.line).trim().split(/\s+/).map((p): [number, number] => { const [px, py] = p.split(',').map(Number); return [px, py] }); if (line.length < 2 || line.length > 400 || line.some((p) => !p.every(Number.isFinite) || Math.abs(p[0]) > 0.9 || p[1] < 0 || p[1] > 2)) no('A line is two or more points on the page, written "x,y x,y": x within 0.9 of the middle and y between 0 and 2.')
      const made = B.addSeam(b, g.id, x.side ?? 'front', line), why = w.lays(g, made.book.garments.find((q) => q.id === g.id)!.cut!.seams!.at(-1)!); if (why) no(why); return made.book } },
  take_out_seam: { says: 'Take a seam of your own out of a pattern again. The read of a garment lists its seams.', needs: { garment: GARMENT, seam: { is: 'text', says: 'the id of the seam' } },
    run: (b, x) => { const next = B.takeSeam(b, garment(b, x.garment).id, x.seam); if (next === b) no(`That pattern has no seam ${x.seam}.`); return next } },
  rename: { says: 'Give a garment another name.', needs: { garment: GARMENT, name: { is: 'text', says: 'its new name' } },
    run: (b, x) => { const name = String(x.name).trim().slice(0, 40); if (!name) no('A name has at least one letter.'); return B.edit(b, garment(b, x.garment).id, { name }) } },
}

/** Do what a command says, or refuse it in words. The book that comes back is a new one; the one given is as it was. */
export function apply<I>(b: B.Book<I>, c: Command, w: World): B.Book<I> {
  const spec = Object.hasOwn(COMMANDS, c.do) ? COMMANDS[c.do] : no(`There is no command ${c.do}. There are: ${Object.keys(COMMANDS).join(', ')}.`), { do: _, ...given } = c
  for (const k of Object.keys(given)) if (!Object.hasOwn(spec.needs, k)) no(`${c.do} takes no ${k}. It takes ${Object.keys(spec.needs).join(', ')}.`)
  for (const [k, n] of Object.entries(spec.needs)) {
    const v = given[k]; if (v === undefined || v === null) { if (n.may) { delete given[k]; continue } no(`${c.do} needs ${k}: ${n.says}.`) }
    if (typeof v !== (n.is === 'text' ? 'string' : n.is === 'number' ? 'number' : 'boolean') || (typeof v === 'number' && !Number.isFinite(v))) no(`${k} is ${n.is === 'text' ? 'text' : n.is === 'number' ? 'a number' : 'true or false'}: ${n.says}.`)
    if (n.one && !n.one.includes(v as string)) no(`${k} is one of ${n.one.join(', ')}.`)
  }
  const next = spec.run(b as Book, given as Record<string, never>, w); return (alike(b as Book, next) ? b : next) as B.Book<I>
}
/** A command that leaves every garment and outfit as it was has changed nothing, and gives the same book back. Pixels are not looked at: no command changes them. */
const alike = (a: Book, b: Book) => a === b || ((a.basket?.length ?? 0) === (b.basket?.length ?? 0) && (a.outfits === b.outfits || JSON.stringify(a.outfits) === JSON.stringify(b.outfits)) && a.garments.length === b.garments.length && a.garments.every((g, i) => g === b.garments[i] || shape(g) === shape(b.garments[i])))
const shape = (g: Garment) => JSON.stringify(g, (k, v) => (k === 'ink' ? undefined : v))

/** Whether a change could move cloth on the figure: a new shape, another cloth, another order. A dye or a print only changes how it looks. */
export const moves = (was: Book, now: Book) => now.garments.length !== was.garments.length || now.garments.some((g, i) => { const o = was.garments[i]; return g !== o && (g.id !== o.id || g.cut !== o.cut || g.made.cloth !== o.made.cloth) }) || (now.outfits !== was.outfits && now.outfits.map((o) => o.wears.join()).join('|') !== was.outfits.map((o) => o.wears.join()).join('|'))

/** Every command as a form to fill in, in the words of JSON Schema: what an assistant is shown. */
export const forms = () => Object.entries(COMMANDS).map(([name, s]) => ({ name, description: s.says, inputSchema: { type: 'object' as const, additionalProperties: false,
  properties: Object.fromEntries(Object.entries(s.needs).map(([k, n]) => [k, { type: n.is === 'text' ? 'string' : n.is === 'number' ? 'number' : 'boolean', description: n.says, ...(n.one && { enum: [...n.one] }) }])),
  required: Object.entries(s.needs).filter(([, n]) => !n.may).map(([k]) => k) } }))
