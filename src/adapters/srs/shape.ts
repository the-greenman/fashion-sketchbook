import { byEdge, type OwnPrint, type SavedBook, type SavedCut, type SavedEdge, type SavedGarment } from '../../core/book.ts'
import type { PieceMade } from '../../core/cloth.ts'
import { taut, type Half } from '../../core/edge.ts'
import type { Pt } from '../../core/geom.ts'
import type { Note } from '../../core/note.ts'
import type { Pose } from '../../core/pose.ts'
import { JOINTS, type Joints } from '../../core/register.ts'
import { TOPICS, type Hand } from '../../core/hands.ts'
import type { Handed } from '../../core/finished.ts'
import type { Print } from '../../core/library.ts'

/**
 * A notebook as records, and records as a notebook. Plain data on both sides: no engine and no files.
 * The types are in `notebook.srspkg.json`. A record points at another by the id SRS gave it, and at a picture by the id of its attached file; both are asked for, so this need not know them.
 */
export type Type = 'sketch' | 'tracing' | 'pattern' | 'garment' | 'outfit' | 'thrown' | 'note' | 'print' | 'edging' | 'pattern-makings' | 'pattern-measures' | 'moved-edge' | 'placed-print' | 'cut-piece' | 'library-part' | 'piece-picture' | 'change' | 'pin-pairs' | 'paper-figure' | 'paper-page' | 'notebook'
export type Values = Record<string, unknown>
export interface Links { /** the id of a record that comes earlier in the list */ to(type: Type, key: string): string; /** the id of a picture's file */ file(ink: string): string }
/** `key` names it among its type. `values` is asked for once everything it points at has an id. */
export interface Rec { type: Type; key: string; /** made by an assistant, and not by you */ ai: boolean; /** what it came from */ from?: { type: Type; key: string }; values(l: Links): Values }

const LIMBS = ['hips', 'back', 'shoulders', 'arm_l', 'fore_l', 'arm_r', 'fore_r', 'thigh_l', 'calf_l', 'thigh_r', 'calf_r'] as const
const posed = (p: Pose) => Object.fromEntries(LIMBS.map((k) => [`turn_${k}`, p[k]])), stands = (v: Values) => Object.fromEntries(LIMBS.map((k) => [k, v[`turn_${k}`]])) as unknown as Pose
const points = (l: Pt[]) => l.map(([x, y]) => ({ x, y })), pins = (h: Half) => h.pins.map(({ id, p: [x, y], corner }) => ({ pin_id: id, x, y, ...(corner !== undefined && { corner }) }))
const edge = (e: SavedEdge) => ({ right: pins(e.right), ...(e.left && { left: pins(e.left) }), ...(e.back.mid && { back_top: points(e.back.mid) }), ...(e.back.low && { back_hem: points(e.back.low) }) })
const some = (name: string, l: unknown[] | undefined) => (l?.length ? { [name]: l } : {})

const marks = (p: Print) => p.marks.map((m) => ({ shape: m.shape, ...(m.at && { at: m.at.map(([across, down]) => ({ across, down })) }), ...(m.shape === 'dot' ? { radius: m.r } : m.shape === 'box' ? { wide: m.w, high: m.h } : { path: m.d }), ...(m.fill && { fill: m.fill }), ...(m.line && { stroke: m.line, stroke_width: m.width }) }))

/** The types written only when a notebook is handed over. The sketchbook does not read them back. */
export const HANDED: readonly Type[] = ['cut-piece', 'library-part', 'piece-picture']
/** What goes along for a reader without the sketchbook, each after what it points at. */
export function along(h: Handed): Rec[] {
  const flat = (l: Pt[]) => l.map(([x, y]) => ({ flat_right: +x.toFixed(5), flat_up: +y.toFixed(5) })), part = (shelf: string, x: { id: string; name: string }, more: Values = {}): Rec => ({ type: 'library-part', key: `${shelf}/${x.id}`, ai: false, values: () => ({ name: x.name, key: x.id, shelf, ...more }) })
  return [
    ...h.parts.kinds.map((k) => part('kind', k)), ...h.parts.sleeves.map((s) => part('sleeve', s)), ...h.parts.prints.map((p) => part('print', p, { times: p.times, marks: marks(p) })),
    ...h.parts.cloths.map((c) => part('cloth', c, { surface: c.surface, weight: c.fabric.weight, stretch: c.fabric.stretch, stiffness: c.fabric.stiffness, ...(c.sheer && { see_through: c.sheer }), ...(c.shine && { shiny: true }) })),
    ...Object.entries(h.pieces).flatMap(([g, l]) => l.map((p, place): Rec => ({ type: 'cut-piece', key: `${g}/now/${p.key}`, ai: false, values: (to) => ({
      name: p.name, key: `${g}/now/${p.key}`, cut_from: to.to('pattern', `${g}/now`), piece: p.key, place, ...p.made, outlines: p.outlines.map((o) => ({ outline_points: flat(o) })),
      cut_edges: p.edges.map((e) => ({ piece_edge: e.edge, edge_line: flat(e.line), edge_long: +e.long.toFixed(5), ...some('sewn_to', e.to.map((t) => ({ sewn_piece: t.piece, sewn_edge: t.edge }))) })) }) }))),
    ...(h.pictures ?? []).filter((p) => h.pieces[p.garment]?.some((q) => q.key === p.piece)).map((p): Rec => { const key = `${p.garment}/now/${p.piece}`; return { type: 'piece-picture', key, ai: false, values: (to) => ({ name: `Drawn on ${p.name}`, key, picture_of: to.to('cut-piece', key), piece_picture: to.file(p.ink), flat_right: +p.at[0].toFixed(5), flat_up: +p.at[1].toFixed(5), picture_wide: p.wide, picture_tall: p.tall }) } }),
  ]
}

/** Every record of a notebook, each after what it points at. */
export function records(b: SavedBook, title = 'Notebook'): Rec[] {
  const out: Rec[] = [], add = (type: Type, key: string, values: Rec['values'], by?: { by?: string }, from?: Rec['from']) => { out.push({ type, key, ai: by?.by === 'assistant', ...(from && { from }), values }) }
  const pairs = (name: string, type: 'tracing' | 'pattern', key: string, e: SavedEdge, by: { by?: string }) => { if (e.left && e.pairs?.length) add('pin-pairs', `${type}/${key}`, (l) => ({ name: `${name}, its pairs of pins`, key: `${type}/${key}`, [`pairs_of_${type}`]: l.to(type, key), paired_pins: e.pairs }), by) }
  const tracing = (name: string, t: SavedGarment['tries'][number], sheet?: string) => { add('tracing', t.id, (l) => ({ name: `${name}, try ${t.n}`, key: t.id, number: t.n, edge: edge(t.edge), front: l.file(t.ink.front), back: l.file(t.ink.back) }), t, sheet ? { type: 'sketch', key: sheet } : undefined); pairs(`${name}, try ${t.n}`, 'tracing', t.id, t.edge, t) }
  const pattern = (name: string, key: string, c?: SavedCut) => { if (!c) return; add('pattern', key, () => ({ name, key, kind: c.kind, edge: edge(c.edge), traced_from: c.from, tracing_unchanged: c.fresh, ...(c.sleeves !== undefined && { sleeves: c.sleeves }), ...(c.sleeve && { sleeve: c.sleeve }), ...some('seams', c.seams?.map((s) => ({ key: s.id, side: s.side, line: points(s.line) }))) }), c, { type: 'tracing', key: c.from }); pairs(name, 'pattern', key, c.edge, c); const e = c.edging
    if (c.makings) add('pattern-makings', key, (l) => ({ name: `${name}, its makings`, key, cut_for: l.to('pattern', key), makings: Object.entries(c.makings!).map(([making, choice]) => ({ making, choice })) }), c)
    if (c.measures) add('pattern-measures', key, (l) => ({ name: `${name}, its measurements`, key, measured_for: l.to('pattern', key), measured: Object.entries(c.measures!).map(([measurement, metres]) => ({ measurement, metres })) }), c)
    for (const m of c.moves ?? []) add('moved-edge', `${key}/${m.piece}/${m.edge}`, (l) => ({ name: `${m.piece}, ${m.edge}, moved`, key: `${key}/${m.piece}/${m.edge}`, edge_of: l.to('pattern', key), piece: m.piece, piece_edge: m.edge, moved_by: m.pins.map((p) => ({ along: p.at, right_by: p.by[0], up_by: p.by[1] })) }), m)
    if (e) add('edging', key, (l) => ({ name: e.name, key, cuts_hem_of: l.to('pattern', key), repeat_wide: e.wide, repeat_deep: e.deep, repeat_line: e.line.map(([across, down]) => ({ across, down })) }), e) }
  const garment = (g: SavedGarment) => {
    for (const t of g.tries) tracing(g.name, t, g.sheet); pattern(`${g.name}, pattern`, `${g.id}/now`, g.cut); pattern(`${g.name}, pattern before`, `${g.id}/before`, g.was)
    add('garment', g.id, (l) => ({
      name: g.name, key: g.id, kind: g.kind, sketch: l.to('sketch', g.sheet), tracings: g.tries.map((t) => l.to('tracing', t.id)), made_of: { cloth: g.made.cloth, colour: g.made.colour, print: g.made.print, sketch_through: g.made.sketch },
      ...some('makings', g.makings && Object.entries(g.makings).map(([making, choice]) => ({ making, choice }))), ...some('pieces', g.pieces && Object.entries(g.pieces).map(([piece, m]) => ({ piece, ...m }))), ...some('paint', g.paint && Object.entries(g.paint).map(([piece, ink]) => ({ piece, ink: l.file(ink) }))),
      ...(g.cut && { pattern: l.to('pattern', `${g.id}/now`) }), ...(g.was && { pattern_before: l.to('pattern', `${g.id}/before`) }), ...(g.fit && { limbs: { follows_arm_l: g.fit.arm_l, follows_arm_r: g.fit.arm_r, follows_legs: g.fit.legs } }),
    }), g)
  }
  const outfit = (o: SavedBook['outfits'][number]) => add('outfit', o.id, (l) => ({ name: o.name, key: o.id, ...some('sketches', o.sheets.map((s) => l.to('sketch', s))), ...some('wears', o.wears.map((g) => l.to('garment', g))) }), o)
  const called = new Map<string, string>([...b.outfits, ...(b.basket ?? []).flatMap((t) => (t.what === 'outfit' ? [t.outfit] : []))].flatMap((o) => o.sheets.map((s, i) => [s, `${o.name}, sketch${i ? ` ${i + 1}` : ''}`] as const))); for (const t of b.basket ?? []) if (t.what === 'sketch') called.set(t.id, t.name)
  for (const s of b.sheets) add('sketch', s.id, (l) => ({ name: called.get(s.id) ?? 'Sketch', key: s.id, ink: l.file(s.ink), lines: l.file(s.lines), ...(s.pose && { pose: posed(s.pose) }) }), s)
  for (const g of b.garments) garment(g)
  for (const t of b.basket ?? []) if (t.what === 'garment') garment(t.garment); else if (t.what === 'try') tracing(t.name, t.try)
  for (const o of b.outfits) outfit(o)
  // an outfit in the basket may name a garment that has gone since: it cannot point at what is not there
  const all = new Set(out.filter((r) => r.type === 'garment').map((r) => r.key)); for (const t of b.basket ?? []) if (t.what === 'outfit') outfit({ ...t.outfit, wears: t.outfit.wears.filter((g) => all.has(g)) })
  for (const t of b.basket ?? []) add('thrown', t.id, (l) => ({
    name: t.name, key: t.id, what: t.what, place: t.at, ...(t.what === 'sketch' && { outfit_key: t.outfit, thrown_sketch: l.to('sketch', t.id) }), ...(t.what === 'outfit' && { thrown_outfit: l.to('outfit', t.id) }), ...(t.what === 'try' && { garment_key: t.garment, thrown_tracing: l.to('tracing', t.id) }),
    ...(t.what === 'garment' && { thrown_garment: l.to('garment', t.id), ...some('worn_in', t.worn.map(([outfit_key, place]) => ({ outfit_key, place }))) }),
  }))
  for (const [place, p] of (b.prints ?? []).entries()) add('print', p.id, () => ({ name: p.name, key: p.id, place, times: p.times, marks: marks(p) }), p)
  const own = new Set((b.prints ?? []).map((p) => p.id))
  for (const g of [...b.garments, ...(b.basket ?? []).flatMap((t) => (t.what === 'garment' ? [t.garment] : []))]) for (const [place, p] of (g.placed ?? []).entries()) add('placed-print', `${g.id}/${p.id}`, (l) => ({ name: `Print on ${g.name}`, key: p.id, lies_on: l.to('garment', g.id), place, print: p.print, ...(own.has(p.print) && { own_print: l.to('print', p.print) }), put_on: p.side, x: p.at[0], y: p.at[1], one_wide: p.wide, ...(p.turn && { turned_by: p.turn }), ...(p.row && { in_a_row: p.row }) }), p)
  for (const n of b.notes ?? []) { const { what, id, piece, pin } = n.about, first = n.text.split('\n')[0]
    add('note', n.id, (l) => ({ name: first.length > 60 ? first.slice(0, 59) + '…' : first, key: n.id, text: n.text, written: new Date(n.when).toISOString(), ...(n.kind && { note_kind: n.kind }), [`about_${what}`]: l.to(what, id), ...(piece && { piece }), ...(pin && { pin_id: pin.id, half: pin.half, side: pin.side }), ...(n.to && { answer_to: n.to }) }), n) }
  for (const h of b.hands ?? []) { const key = `${h.on}/${h.topic}/${h.by ?? 'you'}`; if (out.some((r) => r.type === h.what && r.key === h.on)) add('change', key, (l) => ({ name: `${h.by ? 'The assistant' : 'The person'} changed ${TOPICS[h.topic]}`, key, [`changed_${h.what}`]: l.to(h.what, h.on), topic: h.topic, last_changed: new Date(h.when).toISOString(), times_changed: h.times }), h) }
  for (const [place, f] of (b.figures ?? []).entries()) add('paper-figure', f.id, (l) => ({ name: 'Figure of a paper notebook', key: f.id, place, figure_lines: l.file(f.lines), ...(f.pose && { pose: posed(f.pose) }), joint_places: JOINTS.map((joint) => ({ joint, dots_right: f.joints[joint][0], dots_down: f.joints[joint][1] })) }))
  for (const [place, p] of (b.papers ?? []).entries()) add('paper-page', p.id, (l) => ({ name: 'Page of a paper notebook', key: p.id, place, photo: l.file(p.photo), became: p.sheets.map((s) => l.to('sketch', s)) }))
  add('notebook', 'notebook', (l) => ({ name: title, saved_version: b.version, ...some('outfits', b.outfits.map((o) => l.to('outfit', o.id))), ...some('sketches', b.sheets.map((s) => l.to('sketch', s.id))), ...some('garments', b.garments.map((g) => l.to('garment', g.id))), ...some('basket', b.basket?.map((t) => l.to('thrown', t.id))) }))
  return out
}

/** What lies in an outfit's container, in order: its sketches, then each garment traced from them with its tracings and patterns under it, and under a pattern how its hem is cut, then what it wears from other outfits. Notes lie under what they are about, and answers under their note. */
export function contents(b: SavedBook, outfit: SavedBook['outfits'][number], /** the keys of the cut pieces there are, by pattern */ cut: (pattern: string) => string[] = () => []): { type: Type; key: string; depth: number }[] {
  const at = (type: Type, key: string, depth = 0) => ({ type, key, depth }), own = b.garments.filter((g) => outfit.sheets.includes(g.sheet))
  const notes = (what: Note['about']['what'], id: string) => (b.notes ?? []).filter((n) => !n.to && n.about.what === what && n.about.id === id).flatMap((n) => [at('note', n.id, 1), ...b.notes!.filter((a) => a.to === n.id).map((a) => at('note', a.id, 2))])
  const paired = (type: Type, key: string, e: SavedEdge) => (e.left && e.pairs?.length ? [at('pin-pairs', `${type}/${key}`, 2)] : [])
  return [at('outfit', outfit.id), ...notes('outfit', outfit.id), ...outfit.sheets.flatMap((s) => [at('sketch', s), ...(b.papers ?? []).filter((p) => p.sheets.includes(s)).map((p) => at('paper-page', p.id, 1)), ...notes('sketch', s)]), ...own.flatMap((g) => [at('garment', g.id), ...notes('garment', g.id), ...(g.placed ?? []).map((p) => at('placed-print', `${g.id}/${p.id}`, 1)), ...g.tries.flatMap((t) => [at('tracing', t.id, 1), ...paired('tracing', t.id, t.edge)]), ...([['now', g.cut], ['before', g.was]] as const).flatMap(([k, c]) => (c ? [at('pattern', `${g.id}/${k}`, 1), ...cut(`${g.id}/${k}`).map((p) => at('cut-piece', p, 2)), ...paired('pattern', `${g.id}/${k}`, c.edge), ...(c.makings ? [at('pattern-makings', `${g.id}/${k}`, 2)] : []), ...(c.measures ? [at('pattern-measures', `${g.id}/${k}`, 2)] : []), ...(c.moves ?? []).map((m) => at('moved-edge', `${g.id}/${k}/${m.piece}/${m.edge}`, 2)), ...(c.edging ? [at('edging', `${g.id}/${k}`, 2)] : [])] : []))]), ...outfit.wears.filter((w) => !own.some((g) => g.id === w)).map((w) => at('garment', w))]
}

type Any = any // records are read as they come; `opened` in the core is what decides whether the book is sound
/** The notebook that records stand for. `at` finds a record's values by its id, `ink` the name of the picture in a file. */
export function book(notebook: Values, at: (id: string) => Any, ink: (file: string) => string, /** a record's values, if an assistant made it */ ai: (values: Any) => boolean = () => false, /** the values of every record of a type, for what the notebook’s own record does not list */ every: (type: Type) => Any[] = () => []): SavedBook {
  const by = (v: Any) => (ai(v) ? { by: 'assistant' as const } : {})
  const pts = (l?: Any[]): Pt[] => (l ?? []).map((p) => [p.x, p.y]), pins = (l: Any[]): Half['pins'] => l.map((p) => ({ id: p.pin_id, p: [p.x, p.y] as Pt, ...(p.corner !== undefined && { corner: p.corner }) })), all = (l: unknown) => ((l as string[]) ?? []).map(at)
  const paired = new Map(every('pin-pairs').map((x) => [(x.pairs_of_pattern ?? x.pairs_of_tracing) as string, x.paired_pins as string[]]))
  const edge = (e: Any, id: string): SavedEdge => { const right = pins(e.right), left = e.left && pins(e.left), pairs = left && paired.get(id); return { right: taut(right, left || right), left: left ? taut(left, right) : null, back: { ...(e.back_top && { mid: pts(e.back_top) }), ...(e.back_hem && { low: pts(e.back_hem) }) }, ...(pairs && { pairs }) } }
  const hems = new Map(every('edging').map((e) => [e.cuts_hem_of as string, e])), sewn = new Map(every('pattern-makings').map((m) => [m.cut_for as string, m])), sizes = new Map(every('pattern-measures').map((m) => [m.measured_for as string, m])), moved = every('moved-edge'), placed = every('placed-print').sort((x, y) => x.place - y.place)
  const cut = (id?: string): SavedCut | undefined => { if (!id) return; const c = at(id), h = hems.get(id), m = sewn.get(id), z = sizes.get(id), moves = moved.filter((x) => x.edge_of === id).map((x) => ({ piece: x.piece, edge: x.piece_edge, pins: x.moved_by.map((q: Any) => ({ at: q.along, by: [q.right_by, q.up_by] as Pt })), ...by(x) })).sort(byEdge); return { kind: c.kind, edge: edge(c.edge, id), from: c.traced_from, fresh: c.tracing_unchanged, ...(c.sleeves !== undefined && { sleeves: c.sleeves }), ...(c.sleeve && { sleeve: c.sleeve }), ...(m && { makings: Object.fromEntries(m.makings.map((x: Any) => [x.making, x.choice])) }), ...(c.seams && { seams: c.seams.map((s: Any) => ({ id: s.key, side: s.side, line: pts(s.line) })) }), ...(h && { edging: { name: h.name, wide: h.repeat_wide, deep: h.repeat_deep, line: h.repeat_line.map((q: Any) => [q.across, q.down]), ...by(h) } }), ...(moves.length && { moves }), ...(z && { measures: Object.fromEntries(z.measured.map((x: Any) => [x.measurement, x.metres])) }), ...by(c) } }
  const attempt = (id: string) => { const t = at(id); return { id: t.key, n: t.number, edge: edge(t.edge, id), ink: { front: ink(t.front), back: ink(t.back) }, ...by(t) } }
  const garment = (id: string): SavedGarment => { const g = at(id), on = placed.filter((p) => p.lies_on === id).map((p) => ({ id: p.key, print: p.print, side: p.put_on, at: [p.x, p.y] as Pt, wide: p.one_wide, ...(p.turned_by && { turn: p.turned_by }), ...(p.in_a_row && { row: p.in_a_row }), ...by(p) }))
    const c = cut(g.pattern), was = cut(g.pattern_before), m = g.made_of
    return { id: g.key, name: g.name, kind: g.kind, sheet: at(g.sketch).key, tries: g.tracings.map(attempt), made: { cloth: m.cloth, colour: m.colour, print: m.print, sketch: m.sketch_through }, ...(g.makings && { makings: Object.fromEntries(g.makings.map((x: Any) => [x.making, x.choice])) }), ...(g.pieces && { pieces: Object.fromEntries(g.pieces.map(({ piece, ...x }: Any) => [piece, x as PieceMade])) }),
      ...(g.paint && { paint: Object.fromEntries(g.paint.map((x: Any) => [x.piece, ink(x.ink)])) }), ...(on.length && { placed: on }), ...(c && { cut: c }), ...(was && { was }), ...(g.limbs && { fit: { arm_l: g.limbs.follows_arm_l, arm_r: g.limbs.follows_arm_r, legs: g.limbs.follows_legs } }), ...by(g) }
  }
  const outfit = (o: Any) => ({ id: o.key, name: o.name, sheets: all(o.sketches).map((s) => s.key), wears: all(o.wears).map((g) => g.key), ...by(o) })
  const basket = all(notebook.basket).map((t): NonNullable<SavedBook['basket']>[number] => { const x = { id: t.key, name: t.name, at: t.place }
    return t.what === 'sketch' ? { ...x, what: 'sketch', outfit: t.outfit_key } : t.what === 'outfit' ? { ...x, what: 'outfit', outfit: outfit(at(t.thrown_outfit)) } : t.what === 'try' ? { ...x, what: 'try', garment: t.garment_key, try: attempt(t.thrown_tracing) } : { ...x, what: 'garment', garment: garment(t.thrown_garment), worn: (t.worn_in ?? []).map((w: Any) => [w.outfit_key, w.place]) } })
  const notes = every('note').map((n): Note => { const what = n.about_outfit ? 'outfit' : n.about_sketch ? 'sketch' : 'garment', on = n[`about_${what}`]
    return { id: n.key, about: { what, id: on ? at(on).key : '', ...(n.piece && { piece: n.piece }), ...(n.pin_id && { pin: { half: n.half, id: n.pin_id, side: n.side } }) }, text: n.text, when: Date.parse(n.written), ...(n.note_kind && { kind: n.note_kind }), ...(n.answer_to && { to: n.answer_to }), ...by(n) } }).sort((x, y) => x.when - y.when)
  const prints = every('print').sort((x, y) => x.place - y.place).map((p): OwnPrint => ({ id: p.key, name: p.name, times: p.times, marks: p.marks.map((m: Any) => ({ shape: m.shape, ...(m.at && { at: m.at.map((q: Any) => [q.across, q.down]) }), ...(m.shape === 'dot' ? { r: m.radius } : m.shape === 'box' ? { w: m.wide, h: m.high } : { d: m.path }), ...(m.fill && { fill: m.fill }), ...(m.stroke && { line: m.stroke, width: m.stroke_width }) })), ...by(p) }))
  const hands = every('change').map((c): Hand => { const what = c.changed_garment ? 'garment' : c.changed_sketch ? 'sketch' : 'outfit'; return { on: at(c[`changed_${what}`]).key, what, topic: c.topic, ...by(c), when: Date.parse(c.last_changed), times: c.times_changed } }).sort((x, y) => x.when - y.when)
  const figures = every('paper-figure').sort((x, y) => x.place - y.place).map((f) => ({ id: f.key, lines: ink(f.figure_lines), ...(f.pose && { pose: stands(f.pose) }), joints: Object.fromEntries(f.joint_places.map((j: Any) => [j.joint, [j.dots_right, j.dots_down]])) as Joints }))
  const papers = every('paper-page').sort((x, y) => x.place - y.place).map((p) => ({ id: p.key, photo: ink(p.photo), sheets: all(p.became).map((s) => s.key) }))
  return {
    version: notebook.saved_version as SavedBook['version'], outfits: all(notebook.outfits).map(outfit), garments: ((notebook.garments as string[]) ?? []).map(garment), ...(basket.length && { basket }), ...(notes.length && { notes }), ...(prints.length && { prints }), ...(hands.length && { hands }), ...(figures.length && { figures }), ...(papers.length && { papers }),
    sheets: all(notebook.sketches).map((s) => ({ id: s.key, ink: ink(s.ink), lines: ink(s.lines), ...(s.pose && { pose: stands(s.pose) }), ...by(s) })),
  }
}
