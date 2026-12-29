/** Which colours lie beside a page that has the table to itself (I73): those this page is made of, and none that only happen to come first in the box. */

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
/** The colours of `box` that are on a page, those there is most of first. `px` is its dots as red, green, blue, alpha. A colour of a photo is near none of them, and counts for nothing; so does a speck. */
export function coloursOn(px: ArrayLike<number>, box: readonly string[]): string[] {
  const of = box.map(rgb), n = box.map(() => 0); let all = 0
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 150) continue; all++; const k = of.findIndex((c) => Math.abs(c[0] - px[i]) + Math.abs(c[1] - px[i + 1]) + Math.abs(c[2] - px[i + 2]) < 24); if (k >= 0) n[k]++ }
  return box.map((c, k) => ({ c, n: n[k] })).filter((x) => x.n > all / 500).sort((a, b) => b.n - a.n).map((x) => x.c)
}
/** At most so many: the one in hand, then those used last on this page, then what else is on it. They lie in the order of the box, so none changes its place because another is taken up; one that was fetched from the page comes last. */
export function besidePage(inHand: string, last: readonly string[], page: readonly string[], box: readonly string[], most: number, /** what makes up the number where a page has few colours so far, the first first */ rest: readonly string[] = []): string[] {
  const at = (c: string) => (box.includes(c) ? box.indexOf(c) : box.length); return [...new Set([inHand, ...last, ...page, ...rest])].slice(0, most).sort((a, b) => at(a) - at(b))
}
