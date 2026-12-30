import type { Finished } from './finished.ts'
import { HUNG, kindSaid, makingsFor, saidOf, type Kind } from './kind.ts'
import type { Seam, Turn } from './match.ts'
import { MEASURES, type Measure, type Sizes } from './measures.ts'
import { cm } from './moved.ts'
import { drawnIn, howMany, letters, maps, pagesOf, printed, spread, written, type Mark, type Page, type Paper, type Printed, type Words } from './paper.ts'

/** What is said to somebody who sews for the first time: what to do, in which order, in words that need no sewing book. The seams have the numbers they have on the pieces. */
export interface Step { head: string; text: string; /** the seams it is about */ seams: string[] }
export interface Asked { name: string; kind: Kind; made?: Record<string, string>; /** the body it is cut for */ sizes: Sizes }

/** the pieces that are sewn on for what was said about a garment: a band, a cuff, a collar. They are cut twice, one for the inside */
const isBand = (k: Kind) => { const keys = makingsFor(k).flatMap((m) => m.choices.flatMap((c) => c.piece?.key ?? [])); return (key: string) => keys.some((b) => key === b || key.startsWith(`${b}.`)) }
const list = (l: readonly string[]) => l.join(', ').replace(/, ([^,]*)$/, ' and $1')

/** How far a garment has to open to be put on, if it does: a waist is narrower than what goes through it. */
export function opening(pieces: readonly Finished[], o: Asked): { waist: number; over: number } | undefined {
  if (saidOf(o.kind, o.made).front === 'open') return
  const hung = HUNG.includes(o.kind), sewn = pieces.some((p) => p.key.startsWith('bodice')) && pieces.some((p) => p.key.startsWith('skirt')); if (!hung && !sewn) return
  const waist = pieces.filter((p) => (hung ? !isBand(o.kind)(p.key) : p.key.startsWith('bodice'))).flatMap((p) => p.edges).filter((e) => /^waist(#\d+)?$/.test(e.edge)).reduce((s, e) => s + e.long, 0), over = hung ? o.sizes.hip : o.sizes.bust
  return waist && waist < over + 0.04 ? { waist, over } : undefined
}

export function steps(pieces: readonly Finished[], seams: readonly Seam[], printed: readonly Printed[], o: Asked): Step[] {
  const out: Step[] = [], of = (...t: Turn[]) => seams.filter((s) => t.includes(s.turn)), n = (l: readonly Seam[]) => l.map((s) => `${s.n}`), say = (head: string, s: string[], text: string) => { if (s.length) out.push({ head, seams: s, text }) }, has = (s: Seam, r: RegExp) => [...s.nodes].some((k) => r.test(k))
  const said = saidOf(o.kind, o.made), opens = opening(pieces, o), hung = HUNG.includes(o.kind), drawn = drawnIn(pieces), gathers = [...drawn.values()].some((d) => d.gather), eases = [...drawn.values()].some((d) => !d.gather), sleeves = of('armhole').length > 0, band = isBand(o.kind), bands = printed.filter((p) => band(p.key)), stands = bands.filter((p) => !p.key.startsWith('sleeve'))
  /** the seam down the side of a skirt or a leg: where its front goes over into its back */
  const beside = seams.find((s) => s.turn === 'outseam') ?? seams.find((s) => s.turn === 'seam' && has(s, /front\S*\/seam/) && has(s, /back\S*\/seam/))
  say('Fold the darts', n(of('dart')), 'A dart makes flat cloth round. Fold the piece with the pretty side inside, so that the two dashed lines of the dart lie on each other. Pin it. Sew along the line, from the wide end to the point, and tie the threads there.')
  say('Join the pieces your own seams have parted', [...new Set(letters(pieces).values())], 'Lay the two parts on each other, pretty sides together. Pin and sew, and press the seam open.')
  say('Sew the shoulders', n(of('shoulder')), 'Lay the front on the back, pretty sides together, and sew both shoulders.')
  say('Sew in the sleeves', n(of('armhole')), 'Open the garment out flat. Lay the round top of a sleeve along the armhole, pretty sides together: one notch goes to the front, two notches go to the back. Pin the notches and the ends first, then the rest between them. Sew it, and do the other.')
  say(sleeves ? 'Close the sides and the sleeves' : 'Sew the sides', n(of('side')), sleeves ? 'Fold it at the shoulders with the pretty side inside. Now one long seam runs from the end of the sleeve to the armhole and down the side. Sew it in one go, and then the other side.' : 'Lay the front on the back, pretty sides together, and sew both sides.')
  say('Sew the skirt', n(of('seam')), 'Lay the pieces beside each other in the order of their numbers. Sew them together one after another, pretty sides together, until the last one meets the first.')
  say('Sew the outside of each leg', n(of('outseam')), 'Lay a front leg on a back leg, pretty sides together. Sew down the outside. Do the same with the other leg.')
  say('Sew the inside of each leg', n(of('inseam')), 'Sew down the inside of each leg. Now you have two tubes.')
  say('Join the legs', n(of('middle')), 'Turn one leg so that its pretty side is out, and put it inside the other: now the pretty sides are together. Sew the curve in one go, from the waist at the front down between the legs and up to the waist at the back. Sew it twice, because this seam works hardest.')
  const upper = of('waist').filter((s) => !has(s, /^waistband/)), ends = of('ends'), wristEnds = ends.filter((s) => has(s, /^sleeve/)), waistEnds = ends.filter((s) => !has(s, /^sleeve/))
  say('Sew the skirt to the top', n(upper), 'Turn the skirt inside out and put the top into it, upside down, so that the pretty sides are together and the two waists meet. Match the side seams and pin them first. Sew all round.')
  if (stands.some((p) => p.key.startsWith('waistband'))) say('Put on the waistband', [...n(waistEnds), ...n(of('waist').filter((s) => has(s, /^waistband/)))], `Each part of the band is there twice: one for the outside, one for the inside. Sew the ends of the outside ones together, and the same with the inside ones${opens ? ', but leave the ends open on the side where the zip goes' : ''}. Lay the two bands on each other, pretty sides together, sew along the edge that has no number, and turn them over. Sew the outside one to the waist by its numbers. Fold the edge of the inside one under and sew it down by hand.`)
  if (bands.some((p) => p.key.startsWith('sleeve'))) say('Put on the cuffs', [...n(wristEnds), ...n(of('cuff'))], 'Sew the ends of each cuff together, so that it is a ring. There are two for each sleeve: lay one on the other, pretty sides together, sew along the edge that has no number, and turn them. Pull the outer one over the end of the sleeve, pretty sides together, and sew it on. Fold the inner one under and sew it down by hand. Try whether your hand goes through before you sew.')
  if (stands.some((p) => !p.key.startsWith('waistband'))) say('Put on the collar', n(of('neck')), 'The collar is there twice. Lay one on the other, pretty sides together, and sew along the edge that has no number and the two ends. Turn it. Sew the outer one to the neck by its numbers, fold the inner one under, and sew it down by hand.')
  if (opens) { const above = hung ? [] : of('side').filter((s) => has(s, /^bodice/)), at = [...n(above), ...(beside ? [`${beside.n}`] : [])]
    out.splice(0, 0, { head: 'Before you begin: leave a place to get in', seams: at, text: `The waist is ${cm(opens.waist)} round, and ${cm(opens.over)} has to go through it. So one side stays open for a zip. ${at.length ? `When you come to ${at.length > 1 ? `seams ${list(at)}` : `seam ${at[0]}`}, sew the left side only up to a mark: leave ${hung ? '18 cm open below the waist' : '12 cm open above the waist and 15 cm below it'}.` : `Leave ${hung ? '18 cm' : '27 cm'} of the left side open.`} Put the zip in there before the edges are finished.` }) }
  else if (!hung && said.front !== 'open') out.splice(0, 0, { head: 'Before you begin: will it go over your head?', seams: [], text: 'Nothing in this pattern opens. Cloth that stretches will do. In cloth that does not, pin the pieces together first and try to put it on. If it is too tight, leave one side seam open below the arm and put a zip in there.' })
  const closes = [['front', 'front'], ['back', 'back'], ['fly', 'fly'], ['fastening', 'waist']].filter(([k]) => ['zip', 'buttons', 'back'].includes(said[k])).map(([k, name]) => (said[k] === 'back' ? 'the opening at the back' : `the ${said[k] === 'zip' ? 'zip' : 'buttons'} at the ${name}`))
  if (closes.length) out.splice(1, 0, { head: 'What is only drawn', seams: [], text: `In your drawing there ${closes.length > 1 || closes[0].includes('buttons') ? 'are' : 'is'} ${list(closes)}. This pattern has no opening there. You can sew ${closes.length > 1 || closes[0].includes('buttons') ? 'them' : 'it'} on for show.` })
  if (gathers || eases) { const at = seams.filter((s) => s.edges.some((e) => [...drawn.keys()].some((k) => k.split(' ')[0].split('/')[0] === e.piece && k.split(' ')[1] === e.edge))); say('When one edge is longer than the other', n(at), `${gathers ? 'Where a piece says "gather", sew two rows of long stitches near its edge, pull their threads until it is as short as it says, and spread the folds evenly. ' : ''}${eases ? 'Where it says "ease", it is only a little longer: pin the ends and the middle, and stretch the shorter one gently while you sew.' : ''}`.trim()); if (at.length) { const last = out.pop()!; out.splice(out.findIndex((x) => !/^(Before|What is only)/.test(x.head)), 0, last) } }
  const hem = printed.some((p) => p.hem), raw = printed.some((p) => p.raw), rim = printed.some((p) => p.rim && !band(p.key))
  if (rim || hem || raw) out.push({ head: 'Finish the edges', seams: [], text: [rim && `${hung ? 'The top edge, if nothing is sewn to it' : 'The neck, and every edge without a number that is not a hem'}: fold 1 cm to the inside, pin and sew. Where it curves, snip into the edge every 2 cm, so that it lies flat.`, hem && 'The hem: it has 2 cm to spare. Fold 1 cm to the inside, fold 1 cm again, press it and sew.', raw && 'The edge that is cut in points: it has nothing to spare. Cut it exactly on the line and leave it as it is, in cloth that does not fray, such as felt or jersey.'].filter(Boolean).join(' ') })
  return out
}

/** All the pages of a pattern: what it is and how to print it, how the pages lie together, how it is sewn, and the pieces at life size. */
export function booklet(pieces: readonly Finished[], seams: readonly Seam[], o: Asked, paper: Paper): Page[] {
  const l = printed(pieces, seams, isBand(o.kind)), sheets = spread(l, paper), pages = pagesOf(sheets, paper, o.name), has = (k: string) => pieces.some((p) => p.key.startsWith(k)), measures = (kindSaid(o.kind).measures ?? []).filter((k) => (k !== 'arm' || has('sleeve')) && (k !== 'hip' || !has('bodice') || has('skirt')) && (k !== 'floor' || !has('bodice') || has('skirt'))), whole = (m: number) => `${Math.round(m * 200) / 2} cm`
  const square = (x: number, top: number): Mark[] => [{ line: [[x, top], [x + 50, top], [x + 50, top - 50], [x, top - 50], [x, top]], as: 'cut' }, { text: 'Measure this square.', at: [x + 56, top - 20], size: 4 }, { text: 'Each side has to be 5 cm long.', at: [x + 56, top - 26], size: 4 }]
  const front: Words[] = [
    { head: `${o.name}: a pattern to sew` }, { text: `${pieces.length} pieces at life size, on ${pages.length} pages. The pattern pages have their number at the foot.` },
    { text: `It is cut for ${list(measures.map((k: Measure) => `${MEASURES[k].name.toLowerCase()} ${whole(o.sizes[k])}`))}. Is that not you? Put in your own under Measurements, on the sheet of pieces, and print it again.` },
    { head: 'Print it' }, { mark: '1.', text: 'Print this page first, at 100 %. Not "fit to page".' }, { draw: { tall: 50, marks: square } }, { mark: '2.', text: 'If the square is right, print the rest in the same way.' },
    { mark: '3.', text: 'Where two pages meet, each has half a diamond and the number of the other page. Cut off the white edge on the right and at the foot of a page, along its pale frame. Lay it on its neighbour, frame on frame, and tape it.' },
    { mark: '4.', text: 'Cut the paper pieces out along the outer line. The dashed line inside is where you sew.' },
    { head: 'Cut the cloth' }, { text: 'Try it in an old bed sheet first. The first one never fits quite right, and that is how you find out what to change.' }, { text: 'Lay the arrow on each piece along the threads of the cloth, side by side with its woven edge. Cut the little lines at the edges too, 5 mm deep: they are notches, and two that belong together meet.' }, { text: 'Where two are cut and one is turned over, fold the cloth in two with the pretty side inside, and cut both at once.' },
    ...l.map((p): Words => ({ close: true, mark: `${p.times} ×`, text: `${p.name}${p.turned ? howMany(p).replace(/^Cut \d+/, '') : ''}` })),
  ]
  const sew: Words[] = [{ head: 'How the pages lie together' }, ...maps(sheets, paper), { head: 'Sew it' }, { text: 'Edges with the same number are sewn to each other. Put the pretty sides of the cloth together, pin, and sew on the dashed line, 1 cm from the edge. Press every seam flat before the next one.' }, ...steps(pieces, seams, l, o).flatMap((s, i): Words[] => [{ mark: `${i + 1}.`, text: `${s.head}${s.seams.length ? ` (${s.seams.join(', ')})` : ''}. ${s.text}` }])]
  return [...written(front, paper), ...written(sew, paper), ...pages]
}
