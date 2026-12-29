import type { Book } from './book.ts'

/**
 * Whose hands have been on a thing. Who made it is kept on the thing itself (`Signed`); this says who changed it since: what of it, when last, and how often.
 * It is a tally and not a history: one entry for each thing, topic and person, so it does not grow with the work. What was taken back is not in it.
 */
/** What of a thing was changed. In saved work, so a key is never changed. The words follow "changed". */
export const TOPICS = {
  cloth: 'its cloth, dye or print', prints: 'the prints put on it', drawing: 'what is drawn on it', edge: 'its outline', hem: 'how its hem is cut', sleeves: 'its sleeves', seams: 'its seams', pieces: 'the edges of its pieces', making: 'how it is made', measures: 'the measurements its pieces are cut for',
  pattern: 'its pattern', tracings: 'its tracings', kind: 'what kind of thing it is', name: 'its name', worn: 'what is worn', sketches: 'its sketches', pose: 'how the figure stands',
} as const
export type Topic = keyof typeof TOPICS
export type What = 'garment' | 'sketch' | 'outfit'
export interface Hand { on: string; what: What; topic: Topic; /** left out: the person */ by?: 'assistant'; /** the last time, in milliseconds */ when: number; times: number }

/** The topic of each command. One that is not here changes nothing of a garment, a sketch or an outfit that is worth telling. */
const OF: Record<string, Topic> = {
  dress: 'cloth', dress_piece: 'cloth', piece_as_garment: 'cloth', place_print: 'prints', move_print: 'prints', take_off_print: 'prints', move_pin: 'edge', add_pin: 'edge', take_pin: 'edge', pin_corner: 'edge', pin_alone: 'edge', redraw_edge: 'edge', sides_alike: 'edge', put_shape: 'edge',
  edge_hem: 'hem', sleeves: 'sleeves', cut_seam: 'seams', take_out_seam: 'seams', move_edge: 'pieces', make: 'making', measure: 'measures', cut_pattern: 'pattern', pattern_before: 'pattern', new_try: 'tracings', call_it: 'kind', rename: 'name', name_outfit: 'name', wear: 'worn', layer: 'worn', new_sketch: 'sketches', pose_sheet: 'pose',
}
export const topicOf = (what: { do: string; where?: unknown } | string): Topic | undefined => (what === 'by hand' ? 'drawing' : typeof what === 'string' ? undefined : what.do === 'put_shape' && what.where === 'sleeve' ? 'sleeves' : OF[what.do])

/** The book with this change told of every thing that was there before and is another now. */
export function told<I>(now: Book<I>, was: Book<I>, topic: Topic | undefined, by: 'you' | 'assistant', when: number): Book<I> {
  if (!topic) return now
  const other = (what: What, a: readonly { id: string }[], b: readonly { id: string }[]) => { const had = new Map(b.map((x) => [x.id, x])); return a.flatMap((x) => { const o = had.get(x.id); return o && o !== x ? [{ what, on: x.id }] : [] }) }
  const on = [...other('garment', now.garments, was.garments), ...other('sketch', now.sheets, was.sheets), ...other('outfit', now.outfits, was.outfits)]; if (!on.length) return now
  const hands = [...(now.hands ?? [])]; for (const x of on) { const i = hands.findIndex((h) => h.on === x.on && h.topic === topic && (h.by ?? 'you') === by), h: Hand = { ...x, topic, ...(by === 'assistant' && { by }), when, times: 1 + (hands[i]?.times ?? 0) }; if (i < 0) hands.push(h); else hands[i] = h }
  return { ...now, hands }
}
/** The tally once a change is taken back that others came after. */
export function untold(cur: Hand[] | undefined, was: Hand[] | undefined, now: Hand[] | undefined): Hand[] {
  const same = (a: Hand, b: Hand) => a.on === b.on && a.topic === b.topic && a.by === b.by, mine = (now ?? []).filter((h) => !was?.includes(h))
  return (cur ?? []).flatMap((h) => { const m = mine.find((x) => same(x, h)); if (!m) return [h]; if (m === h) return was?.filter((x) => same(x, h)) ?? []; return h.times > 1 ? [{ ...h, times: h.times - 1 }] : [] })
}
/** The tally once a change that was taken back is done again: `had` is how it stood before that, `left` after. */
export function toldAgain(cur: Hand[] | undefined, had: Hand[] | undefined, left: Hand[] | undefined): Hand[] {
  const same = (a: Hand, b: Hand) => a.on === b.on && a.topic === b.topic && a.by === b.by, out = [...(cur ?? [])]
  for (const h of (had ?? []).filter((x) => !left?.includes(x))) { const i = out.findIndex((x) => same(x, h)); if (i < 0) out.push({ ...h, times: 1 }); else out[i] = { ...out[i], when: Math.max(out[i].when, h.when), times: out[i].times + 1 } }
  return out
}
/** Whose hands were on a thing, the last first. */
export const handsOn = (b: Pick<Book<unknown>, 'hands'>, on: string): Hand[] => (b.hands ?? []).filter((h) => h.on === on).sort((x, y) => y.when - x.when)
/** What of saved hands can be read. */
export const readHands = (l: unknown): Hand[] => (Array.isArray(l) ? l : []).filter((h) => h && typeof h.on === 'string' && ['garment', 'sketch', 'outfit'].includes(h.what) && Object.hasOwn(TOPICS, h.topic) && Number.isFinite(h.when) && Number.isInteger(h.times) && h.times > 0).map(({ on, what, topic, by, when, times }) => ({ on, what, topic, ...(by === 'assistant' && { by }), when, times }))
