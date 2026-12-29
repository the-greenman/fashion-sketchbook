import bodice from '../library/blocks/bodice.json'
import trousers from '../library/blocks/trousers.json'

/** The two basic patterns everything with a body or legs is cut from. They are drafted for one body and fit no other. */
export interface Blocks { bodice: typeof bodice; trousers: typeof trousers }
/** Whoever drafts them from what a tape measured. The one there is, is FreeSewing's (`adapters/draft-freesewing.ts`). */
export interface Drafter { bodice(tape: { waistY: number; hpsY: number; measurements: Record<string, number> }): Blocks['bodice']; trousers(tape: { waistY: number; seatY: number; crotchY: number; measurements: Record<string, number> }): Blocks['trousers'] }
/** Those of the figure in this app, drafted once by `scripts/`. */
export const OWN: Blocks = { bodice, trousers }
/** The blocks a body is cut from: its own, if it was shaped to other measurements. */
export const blocksOf = (fig: { blocks?: Blocks }): Blocks => fig.blocks ?? OWN
