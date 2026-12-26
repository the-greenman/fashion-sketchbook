import { getStroke } from 'perfect-freehand'
import type { Pt } from './geom.ts'

export type BrushKind = 'pen' | 'crayon' | 'eraser' | 'scissors'
export interface Brush { kind: BrushKind; color: string; /** ink-canvas pixels */ size: number }
/** x, y in ink-canvas pixels, pressure 0..1 */
export type Sample = [number, number, number]

/** The filled outline of a stroke. A mouse has no pressure, so its strokes thin with speed instead. */
export const strokeShape = (samples: Sample[], { kind, size }: Brush, stylus: boolean, done: boolean): Pt[] =>
  getStroke(samples, { size, thinning: kind === 'pen' ? 0.55 : 0.12, smoothing: 0.6, streamline: 0.45, simulatePressure: !stylus, last: done }) as Pt[]

/** The same stroke across the figure's centre line. */
export const mirrored = (samples: Sample[], width: number): Sample[] => samples.map(([x, y, p]) => [width - x, y, p])
