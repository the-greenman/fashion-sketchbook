/** What can be measured on somebody, in metres. The words and how far each may go are said here, and which of them matter to a garment is said with its kind. */
export const MEASURES = {
  bust: { name: 'Bust', says: 'round the fullest part', least: 0.7, most: 1.3 },
  waist: { name: 'Waist', says: 'round the narrowest part', least: 0.5, most: 1.2 },
  hip: { name: 'Hips', says: 'round the widest part', least: 0.75, most: 1.4 },
  arm: { name: 'Arm', says: 'from the shoulder to the wrist', least: 0.45, most: 0.7 },
  floor: { name: 'Waist to floor', says: 'down the side', least: 0.8, most: 1.45 },
} as const
export type Measure = keyof typeof MEASURES
/** All of somebody's. */
export type Sizes = Record<Measure, number>
/** The measurements that were changed, and only those. */
export type Measured = Partial<Record<Measure, number>>
export const isMeasure = (k: string): k is Measure => Object.hasOwn(MEASURES, k)
/** What of saved or asked-for measurements can be used: known ones, within reach, to the half centimetre. Nothing if none is left. */
export function readMeasured(m: unknown): Measured | undefined {
  const l = Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => isMeasure(k) && typeof v === 'number' && Number.isFinite(v)).map(([k, v]) => { const { least, most } = MEASURES[k as Measure]; return [k, Math.round(Math.max(least, Math.min(most, v as number)) * 200) / 200] })
  return l.length ? Object.fromEntries(l) : undefined
}

/** The measurements of the body that is cut for: what was changed, and the figure's own. Hips and bust are never left far behind a waist that outgrows them, since nobody is made like that and no pattern can be drafted for it. */
export function sizesOf(m: Measured | undefined, own: Sizes): Sizes {
  const s = { ...own, ...m }; return { ...s, hip: Math.max(s.hip, s.waist * 0.92), bust: Math.max(s.bust, s.waist * 1.06) }
}
/** How many times as large each part of a body is as the figure's. */
export interface Ratios extends Sizes { neck: number; shoulders: number; back: number; rise: number; thigh: number; knee: number; upperArm: number }
/** What nobody was asked follows from what was changed: somebody wider in the bust has a wider neck, but not by as much. */
export function ratios(m: Measured, own: Sizes): Ratios {
  const to = sizesOf(m, own), of = (k: Measure) => to[k] / own[k], bust = of('bust'), waist = of('waist'), hip = of('hip'), some = (r: number, share: number) => 1 + (r - 1) * share
  return { bust, waist, hip, arm: of('arm'), floor: of('floor'), neck: some(bust, 0.5), shoulders: some(bust, 0.35), back: some(bust, 0.2), rise: some(hip, 0.1) * some(of('floor'), 0.5), thigh: some(hip, 0.95), knee: some(hip, 0.7), upperArm: some(bust, 0.8) }
}
