/** What the seam down the middle of a piece is called, where a garment opens there (`middle.ts`), and with it the names of the two halves: `bodice.back/middle.r` is the one on the wearer's right. */
export const MIDDLE = 'middle'
/** Which half of a piece this is, if it is one. */
export const halfOf = (key: string): 'l' | 'r' | undefined => new RegExp(`/${MIDDLE}\\.([lr])(?=/|$)`).exec(key)?.[1] as 'l' | 'r' | undefined
/** The name the two halves of a piece share. */
export const wholeOf = (key: string) => (halfOf(key) ? key.replace(new RegExp(`/${MIDDLE}\\.[lr](?=/|$)`), '') : undefined)
/** Whether a half lies on the right of the middle as its piece lies flat. The gore at the back of a skirt is laid out as seen from the front. */
export const liesRight = (key: string) => (halfOf(key) === 'r') !== key.startsWith('skirt.back')
