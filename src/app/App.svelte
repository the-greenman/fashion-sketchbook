<script lang="ts">
  import Camera from '@lucide/svelte/icons/camera'
  import DoorOpen from '@lucide/svelte/icons/door-open'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen-line'
  import Shapes from '@lucide/svelte/icons/shapes'
  import Basket from '@lucide/svelte/icons/trash-2'
  import Maximize from '@lucide/svelte/icons/maximize'
  import Library from '@lucide/svelte/icons/library'
  import Pin from '@lucide/svelte/icons/pin'
  import PinOff from '@lucide/svelte/icons/pin-off'
  import Unlink from '@lucide/svelte/icons/unlink-2'
  import Before from '@lucide/svelte/icons/undo-dot'
  import Upright from '@lucide/svelte/icons/align-vertical-justify-center'
  import Sharp from '@lucide/svelte/icons/chevron-up'
  import Scissors from '@lucide/svelte/icons/scissors'
  import Spline from '@lucide/svelte/icons/spline'
  import Redo from '@lucide/svelte/icons/redo-2'
  import Undo from '@lucide/svelte/icons/undo-2'
  import { onMount, tick, untrack } from 'svelte'
  import { CLOTHS, PRINTS, twins, type Made, type PieceMade } from '../core/cloth.ts'
  import { frontOf } from '../core/edge.ts'
  import { PAGE } from '../core/figure.ts'
  import type { Pt } from '../core/geom.ts'
  import { LINE } from '../core/pieces.ts'
  import { ACROSS } from '../core/library.ts'
  import { CUT, HUNG, kindName, kindSaid, topOf, type Kind } from '../core/kind.ts'
  import { PAPERS } from '../core/paper.ts'
  import { frameOf, holdsOf } from '../core/placed.ts'
  import { inRoom, whole } from '../core/window.ts'
  import { alone, cutting, INK_H, INK_W, stamp, toInk } from '../stage/ink.ts'
  import AtHand from '../ui/AtHand.svelte'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Drawers from '../ui/Drawers.svelte'
  import Field from '../ui/Field.svelte'
  import Fold from '../ui/Fold.svelte'
  import Index from '../ui/Index.svelte'
  import Next from '../ui/Next.svelte'
  import Nib from '../ui/Nib.svelte'
  import Note from '../ui/Note.svelte'
  import Notes from '../ui/Notes.svelte'
  import Order from '../ui/Order.svelte'
  import Pad from '../ui/Pad.svelte'
  import Paints from '../ui/Paints.svelte'
  import Segments from '../ui/Segments.svelte'
  import Sheets from '../ui/Sheets.svelte'
  import Rail from '../ui/Rail.svelte'
  import Shelf from '../ui/Shelf.svelte'
  import Tile from '../ui/Tile.svelte'
  import Slider from '../ui/Slider.svelte'
  import Strip from '../ui/Strip.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tool from '../ui/Tool.svelte'
  import Trail from '../ui/Trail.svelte'
  import { CRAYONS } from './crayons.ts'
  import { PhotoImport } from './photo-import.svelte.ts'
  import { Laid } from './pull.svelte.ts'
  import PhotoFit from './PhotoFit.svelte'
  import { PAINT, Table, TURN_PIN, type Tool as ToolId } from './table.svelte.ts'
  import Thread from './Thread.svelte'
  import Corner from '../ui/Corner.svelte'
  import { tagged, toTag } from '../core/match.ts'
  /** The one screen: a sheet in the middle, tools on one side, slips on the other, piles and pads at the near edge. Which sheet it is decides the rest. */
  let host: HTMLElement, stageEl: HTMLCanvasElement, under = $state<HTMLCanvasElement>()!, over = $state<HTMLCanvasElement>()!, leaf = $state<HTMLElement>()!
  let t = $state.raw<Table>(), error = $state(''), rest = $state({ x: 0, y: 0, w: 1, h: 1 }), room = $state({ x: 0, y: 0, w: 1, h: 1 }), foot = $state({ x: 0, y: 0 }), narrow = $state(false), tall = $state(false), rolled = $state(false), toolRolled = $state(false), part = $state<'colour' | 'cloth' | 'print'>('colour'), drawer = $state<'files' | 'shapes' | 'door' | 'basket' | 'records' | ''>(''), shelf = $state(''), line = $state<Line | ''>(''), draft = $state(''), noteOn = $state<string>(), photo = $state.raw<PhotoImport>()
  /** The closed lines of a slip (I77). One is open at a time, and it is still open on the next thing you go to. */
  type Line = 'two' | 'over' | 'made' | 'making' | 'once' | 'sewn' | 'sizes' | 'paper' | 'on paper' | 'colours' | 'shelf' | 'poses' | 'notes' | 'more'
  /** the tape that is being pulled, and what it says */
  let pull = $state<{ id: string; cm: number }>()
  const opened = (x: Line) => (t?.noting ? 'notes' : line) === x
  function unfold(x: Line, on: boolean) { if (on) { t!.noting = x === 'notes'; line = x === 'notes' ? '' : x } else if (opened(x)) { t!.noting = false; line = '' } }
  /** what a garment is made of, as its line says it */
  const madeSaid = (m: Made) => { const p = [...PRINTS, ...(t?.prints ?? [])].find((q) => q.id === m.print); return [CLOTHS.find((c) => c.id === m.cloth)?.name, p?.marks.length ? p.name.toLowerCase() : ''].filter(Boolean).join(', ') }
  const makingSaid = () => { const l = (t?.makings ?? []).flatMap((m) => (m.value === m.choices[0].id ? [] : [m.choices.find((c) => c.id === m.value)?.name ?? ''])); return l.length > 2 ? `${l.length} things` : l.join(', ') || 'Plain' }
  const d = (l: Pt[], z = true) => 'M' + l.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + (z ? 'Z' : '')
  const mm = ([x, y]: Pt): Pt => [x * 1000, y * 1000]
  /** Every sheet lies on the table, as large as it is pulled, and the table leaves it the room (I50). */
  const sheet = $derived(!!t && t.place !== 'figure' && t.place !== 'book')
  const laid = new Laid(() => { const r = host?.getBoundingClientRect(); return { rest, room, marks: t?.tool !== 'pin' && t?.place !== 'pick', host: [r?.left ?? 0, r?.top ?? 0], most: t?.mat ? 8 : 5 } }, {
    down: (e) => { const pen = e.pointerType === 'pen', reach = e.pointerType === 'mouse' ? 14 : 24; if (t!.pieces) t!.paintDown(onCloth(e), e.pressure || 0.5, pen, reach * cloth.dot); else t!.down(at(e), pen, reach * units) },
    move: (e) => { for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) if (t!.pieces) t!.paintMove(onCloth(c), c.pressure || 0.5); else t!.move(at(c)) },
    up: (lost) => { if (t!.pieces) { t!.paintUp(lost); if (!lost && (t!.chosen || t!.cutEdges.on)) rolled = false } else if (lost) t!.letBe(); else t!.up() },
    taps: (way) => t!.byTap(way), tap: (e) => { if (t!.pieces) { t!.tapPiece(onCloth(e)); if (t!.chosen) rolled = false } } })
  const rect = $derived(sheet ? laid.lies : rest), only = $derived(sheet && laid.only)
  /** the pieces on their sheet, which has a head and a foot of its own: what is seen of them, in metres, and how much of that one pixel is */
  const SIDES = 16, HEAD = 34, ENDS = 86, cloth = $derived.by(() => { const wide = Math.max(1, rect.w - SIDES), seen = whole(t?.pieces?.w ?? 1, t?.pieces?.h ?? 1, wide / Math.max(1, rect.h - ENDS)); return { seen, dot: seen.w / wide } })
  const onCloth = (e: MouseEvent): Pt => { const r = leaf.getBoundingClientRect(); return [cloth.seen.x + (e.clientX - r.left - SIDES / 2) * cloth.dot, cloth.seen.y + (e.clientY - r.top - HEAD) * cloth.dot] }
  /** the small figure beside a pattern that has the table */
  let inset = $state<{ x: number; y: number; w: number; h: number }>()
  /** the colours of this page, looked for when it is given the table */
  $effect(() => { if (t?.marks && t.tools.length) { void [t.here, t.side, only]; untrack(() => t!.lookAtColours()) } })
  const named = (c: string) => CRAYONS.find((x) => x[1] === c) ?? (['Fetched from the page', c] as const)
  const TOOLS: Record<ToolId, { name: string; icon: typeof Pen | typeof Crayon; does?: string }> = { pen: { name: 'Pen', icon: Pen }, crayon: { name: 'Crayon', icon: Crayon }, eraser: { name: 'Eraser', icon: Eraser }, pin: { name: 'Pins', icon: Pin, does: 'Drag a pin to change the shape. Tap the thread to put in one more. Hold still on either and see what else you can do.' }, edge: { name: 'Edge', icon: Spline, does: 'Draw a stretch of the edge again. Start and end on the thread, and only that stretch is replaced. This tool moves no pin.' } , scissors: { name: 'Scissors', icon: Scissors, does: 'Draw a line across the cloth, from edge to edge, and it is cut there: a seam of your own. The pieces it crosses are two, and each can have its own cloth. The edge does not move. Tap a seam to take it out.' } }, KIND = CUT.map((id) => ({ id, name: kindName(id) }))
  const NOTES = [{ id: 'plain', name: 'A note' }, { id: 'aim', name: 'What I am after' }, { id: 'question', name: 'A question' }, { id: 'decision', name: 'Decided' }] as const
  /** how large one repeat of a print can be, by how many go across the 40 cm a cloth repeats in. The `big` ones are offered; another is there while it is the one chosen. */
  const SIZES = Array.from({ length: 16 }, (_, i) => ({ id: `${i + 1}`, name: `${Math.round((ACROSS * 1000) / (i + 1)) / 10} cm`, big: [1, 2, 4, 8, 16].includes(i + 1) }))
  /** Turn the sheet over, as you would to look through it from behind. */
  function turnOver() { const to = t!.side === 'front' ? 'back' : 'front', still = matchMedia('(prefers-reduced-motion: reduce)').matches; if (still) return t!.look(to); void leaf.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 130).finished.then(() => { t!.look(to); leaf.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 160) }) }
  let turning = false
  /** Turn a page of the notebook (I81). The page that goes is a likeness of it, so the new one can be drawn on at once. A page that has the whole table keeps it. */
  async function turnPage(way: 1 | -1) {
    if (turning) return; const wide = only, still = wide || matchMedia('(prefers-reduced-motion: reduce)').matches, was = t!.sheet, old = still ? undefined : (leaf.cloneNode(true) as HTMLElement)
    if (old) { const to = old.querySelectorAll('canvas'); leaf.querySelectorAll('canvas').forEach((c, i) => to[i].getContext('2d')!.drawImage(c, 0, 0)); old.inert = true; old.setAttribute('aria-hidden', 'true'); old.style.pointerEvents = 'none'; for (const x of old.querySelectorAll('.on, .tag')) x.remove() }
    t!.leafOn(way); await tick(); if (wide) laid.lay(); if (!old || t!.sheet === was) return
    turning = true; const flat = { transform: 'perspective(3200px) rotateY(0)' }, over = { transform: 'perspective(3200px) rotateY(-92deg)' }, el = way > 0 ? old : leaf; if (way > 0) leaf.after(old); else leaf.before(old)
    el.style.transformOrigin = '0 50%'; if (way < 0) leaf.style.pointerEvents = 'none'
    try { await el.animate(way > 0 ? [flat, over] : [over, flat], { duration: 300, easing: way > 0 ? 'ease-in' : 'ease-out' }).finished } finally { old.remove(); leaf.style.transformOrigin = leaf.style.pointerEvents = ''; turning = false }
  }
  $effect(() => { if (t) { void [t.place, t.sheet, t.garment, t.attempt, t.onTable]; untrack(() => t!.leaveOff()) } })
  /** Everything has its spot (I37): what is left in the middle goes to the sheet, and on the mat to the sheet and the figure. */
  function layout() {
    const W = host.clientWidth, H = host.clientHeight, p = t?.place; narrow = W < 760; tall = !narrow && W < 1000; const x0 = narrow ? 12 : tall ? 84 : 290, x1 = W - (narrow ? 12 : tall ? 296 : 290), y0 = narrow ? 124 : 66, y1 = H - (narrow ? 296 : t?.mat ? 74 : 26) - (tall ? (t?.place === 'figure' ? 206 : 140) : 0) - (!narrow && (p === 'trace' || p === 'pattern') ? 26 : 0) // a sheet that turns over has its corner free: its foot lies below it
    const fit = (ratio: number, a: number, b: number, c: number, e: number) => { const h = Math.max(40, Math.min(e - b, (c - a) / ratio)), w = h * ratio; return { x: (a + c - w) / 2, y: (b + e - h) / 2, w, h } }, page = PAGE.w / PAGE.h, v = t?.view
    let fig = fit(page, x0, y0, x1, y1); rest = fig; room = narrow ? { x: 8, y: 56, w: W - 16, h: H - 56 - 134 } : { x: 88, y: 56, w: W - 88 - 70, h: H - 66 }; inset = only && t?.mat ? (narrow ? { x: 8, y: 56, w: 84, h: 126 } : { x: 12, y: H - 252, w: 160, h: 240 }) : undefined; if (inset) room = narrow ? { ...room, y: 190, h: H - 190 - 134 } : { ...room, x: 184, w: W - 184 - 70 }
    if ((p === 'pattern' || p === 'pieces') && v) { const beside = x1 - x0 > (y1 - y0) * 0.8; if (beside) { const m = x0 + (x1 - x0) * 0.52; rest = fit(v.w / v.h, x0, y0, m - 8, y1); fig = fit(page, m - 30, y0, x1 + 30, y1) } else { const m = y0 + (y1 - y0) * 0.5; fig = fit(page, x0, y0 - 10, x1, m + 20); rest = fit(v.w / v.h, x0, m + 8, x1, y1) } }
    foot = { x: x0 + 14, y: y1 - 22 }; t?.layout(W, H, inset ?? fig)
  }
  onMount(() => { const r = new ResizeObserver(layout); void Table.open(stageEl, import.meta.env.BASE_URL + 'body.glb').then((x) => { t = x; r.observe(host); layout() }).catch((e) => (error = e.message)); return () => r.disconnect() })
  $effect(() => { if (t) { void [t.drawn, t.place, t.side, t.sheet, t.attempt, t.through, t.book, t.moving]; if (over) t.paint(under, over) } })
  $effect(() => { if (t) { void [t.place, t.view, only]; untrack(layout) } })
  $effect(() => { if (t) { void [t.place, t.garment, t.sheet]; untrack(() => laid.whole()) } })
  $effect(() => { if (t) document.documentElement.dataset.top = t.mat ? 'mat' : 'wood' })
  // the record behind the sheet follows it, a moment after each change, while its drawer is open
  $effect(() => { if (t && drawer === 'records') { void t.book; const s = t, [type, key] = s.record, soon = setTimeout(() => void s.records.show(type, key), untrack(() => s.records.card) ? 900 : 0); return () => clearTimeout(soon) } })
  const at = (e: PointerEvent) => { const r = leaf.getBoundingClientRect(), v = t!.view; return [v.x + ((e.clientX - r.left) / r.width) * v.w, v.y + ((e.clientY - r.top) / r.height) * v.h, e.pressure || 0.5] as [number, number, number] }
  /** What touches the paper is for the paper. Without this an iPad looks at the pen first, for handwriting or a double tap, and lines go missing (WebKit bug 217430). */
  $effect(() => { const el = leaf; if (!el) return; const ours = (e: TouchEvent) => { if (e.cancelable && !(e.target as Element).closest('button, input, textarea, a')) e.preventDefault() }; for (const k of ['touchstart', 'touchmove'] as const) el.addEventListener(k, ours, { passive: false }); return () => { for (const k of ['touchstart', 'touchmove'] as const) el.removeEventListener(k, ours) } })
  function down(e: PointerEvent) { if (!e.button) leaf.setPointerCapture(e.pointerId); laid.down(e) }
  /** A tap on the figure goes to that garment's pattern, or beside the pieces to the piece. A drag turns the figure, which the stage does itself. */
  let from: [number, number] | undefined
  function tapped(e: PointerEvent) { const f = from; from = undefined; if (!f || !t?.mat || Math.hypot(e.clientX - f[0], e.clientY - f[1]) > 6) return; if (only) return laid.whole(); const r = stageEl.getBoundingClientRect(); t.tap(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); if (t.pieces && t.chosen) { rolled = false; const p = t.pieces.pieces.find((q) => twins(q.key) === t!.piece); if (p) showCloth([p.x + p.w / 2, p.y + p.h / 2]) } }
  /** the other button of a mouse asks for what a hold asks for */
  function other(e: MouseEvent) { if (t?.tool !== 'pin') return; e.preventDefault(); if (t.pieces) return t.hold(onCloth(e), 24 * cloth.dot); const [x, y] = at(e as PointerEvent); t.hold([x, y], 24 * units) }
  const showCloth = (q: Pt) => laid.show(onScreen(q))
  /** pixels to one dot of the size of a mark */
  const marking = $derived(t?.pieces ? 1 / PAINT / cloth.dot : rect.w / INK_W)
  const CAN = { smooth: Spline, corner: Sharp, alone: Unlink, out: PinOff, pin: Pin, straight: Upright, drafted: Before }
  /** where a place on the sheet in front of you lies on the table */
  const onScreen = (q: Pt): Pt => { if (t!.pieces) { const v = cloth.seen; return [rect.x + SIDES / 2 + (q[0] - v.x) / cloth.dot, rect.y + HEAD + (q[1] - v.y) / cloth.dot] } const v = t!.view; return [rect.x + ((q[0] - v.x) / v.w) * rect.w, rect.y + ((q[1] - v.y) / v.h) * rect.h] }
  function keys(e: KeyboardEvent) { if (e.key === 'Escape' && t?.offer) return t.putAway(); if (!t || photo || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'z' || e.key === 'y')) { e.preventDefault(); return e.shiftKey || e.key === 'y' ? t.redo() : t.undo() } if (e.ctrlKey || e.metaKey || e.altKey) return; const k = ({ p: 'pen', c: 'crayon', e: 'eraser', m: 'pin', r: 'edge', s: 'scissors' } as Record<string, ToolId>)[e.key]; if (k && t.tools.includes(k)) t.tool = k; if (sheet) { if (e.key === '+' || e.key === '=') laid.by(1.4); if (e.key === '-') laid.by(1 / 1.4); if (e.key === '0') laid.whole() } if (e.key === 't' && !t.mat) t.go(t.place === 'pick' ? 'sketch' : 'pick') }
  /** units of the page in one pixel of the screen */
  const units = $derived((t?.view.w ?? INK_W) / rect.w)
  const piles = $derived.by(() => { if (!t) return []; const s = t // not `drawn`: that changes at every step of the pen, and each picture is a canvas
    // while you draw and nothing is traced, only pages lie there; the figure too once this notebook has a garment it could wear
    const o = s.onTable, own = s.outfit, drawing = !own.length && (s.place === 'sketch' || s.place === 'pick'), lent = s.wearing.filter((g) => !own.includes(g)) // garments this outfit wears that were drawn for another
    const paper = (id: string, i: number) => { const p = s.sheets.find((x) => x.id === id)!; return [{ id: 'p' + id, name: i ? `Sketch ${i + 1}` : 'Sketch', image: s.thumb({ ink: p.ink, pose: p.pose }), kind: 'paper' as const }] }
    const made = (g: (typeof own)[number]) => (g.cut ? [{ id: 'c' + g.id, name: 'Pattern', image: s.thumb({ edge: frontOf(g.cut.edge), dye: g.made.colour, paper: '#f4f3ee' }), kind: 'pattern' as const }, { id: 'q' + g.id, name: 'Pieces', image: s.thumb({ edge: frontOf(g.cut.edge), laid: s.cutUp(g), dye: g.made.colour, paper: '#f4f3ee' }), kind: 'pattern' as const }] : [{ id: 'gc' + g.id, name: 'Pattern', kind: 'pattern' as const, ghost: true }])
    const garment = (g: (typeof own)[number]) => [...g.tries.map((x) => ({ id: 't' + x.id, name: x.n > 1 ? `try ${x.n}` : g.name, image: s.thumb({ ink: x.ink.front, edge: frontOf(x.edge), dye: g.made.colour }), kind: 'tracing' as const })), ...made(g)]
    // the notebook first, shut. Then only the open outfit: its sketches, a pile for each garment, and the figure that wears them. What could come next lies in its place as an empty outline.
    return [[{ id: 'b', name: 'Notebook', kind: 'book' as const }], ...(s.place === 'book' ? [] : [...o.sheets.map(paper), ...(own.length || !o.sheets.length || drawing ? [] : [[{ id: 'gt', name: 'A tracing', kind: 'tracing' as const, ghost: true }]]), ...own.map(garment), ...lent.map((g) => made(g).map((x, i) => (i ? x : { ...x, name: g.name }))), ...(drawing && !s.garments.some((g) => g.cut) ? [] : [[{ id: 'f' + o.id, name: o.name, image: s.thumb({ worn: s.wearing }), kind: 'figure' as const }]])])] })
  /** the outfits of the notebook and the garments of the wardrobe, each with its picture */
  const outfits = $derived.by(() => { if (!t || t.place !== 'book') return []; const s = t; return s.outfits.map((o) => ({ id: o.id, name: o.pages > 1 ? `${o.name}, ${o.pages} pages` : o.name, image: s.thumb(o.sketch ? { ink: o.sketch.ink, pose: o.sketch.pose, worn: o.worn } : { worn: o.worn }) })) })
  const wardrobe = $derived.by(() => { if (!t || t.place !== 'figure') return []; void t.drawn; const s = t; return s.wardrobe.map((w) => ({ ...w, image: s.thumb({ edge: frontOf(w.garment.cut!.edge), dye: w.garment.made.colour }) })) })
  const seenCut = new Map<string, string>(), swatch = (m: Made, x: Partial<Made>) => { const y = { ...m, ...x }, own = t?.book.prints, p = own?.find((q) => q.id === y.print), k = [y.cloth, y.colour, y.print, p ? JSON.stringify([p.times, p.marks]) : ''].join(); if (!seenCut.has(k)) seenCut.set(k, cutting(y, own).toDataURL()); return seenCut.get(k)! }
  async function usePhoto(file?: Blob) { if (!file || !t) return; try { photo = new PhotoImport(await createImageBitmap(file), (p) => t!.figure(p), t.book.figures) } catch { t.say('That picture could not be read. A JPEG or PNG works best.') } }
</script>

<svelte:window onkeydown={keys} onpointerdown={(e) => { if (t?.offer && !(e.target as Element).closest?.('.page, [aria-label^="At this"]')) t.putAway() }} />
<main bind:this={host} class={{ narrow, tall, only }}>
  <h1>Fashion sketchbook</h1>
  <canvas class={{ stage: true, small: !!inset }} bind:this={stageEl} aria-label="The figure" style:visibility={t?.mat ? 'visible' : 'hidden'} style:clip-path={inset && `inset(${inset.y}px calc(100% - ${inset.x + inset.w}px) calc(100% - ${inset.y + inset.h}px) ${inset.x}px round 4px)`} onpointerdown={(e) => (from = [e.clientX, e.clientY])} onpointerup={tapped}></canvas>
  <!-- the way back: it names where it goes, in full where there is room -->
  {#snippet wayBack(short: boolean)}{#if t?.wayBack}{const b = $derived(t.wayBack)}<Next back onclick={b.go}>{#if short}<span aria-label={b.says}>Go back</span>{:else}{b.says}{/if}</Next>{/if}{/snippet}
  <!-- throwing away the sheet in front of you: on its slip, never among the tools -->
  <!-- any file may be picked: an iPad does not know what .srs is, and would grey it out -->
  {#snippet openBook()}<label class="file"><input type="file" onchange={(e) => { void t!.bring(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /><span>Open a notebook file</span></label>{/snippet}
  <!-- how the figure of a page can stand: in sight on an empty page, where it is chosen, and one line down after that -->
  {#snippet poses()}<Shelf label="Poses" across={4}>{#each t!.poses as p (p.id)}<Tile tall name={p.name} image={p.image} on={t!.blank && p.on} onclick={() => t!.setPose(p.id)} />{/each}</Shelf>{/snippet}
  {#snippet toss()}{#each t?.hands ?? [] as h (h)}<p>{h}</p>{/each}{#if t?.throwable}<Button onclick={() => t!.throwAway()}>{t.throwable.says}</Button>{/if}{/snippet}
  <!-- the notes on what is in front of you: the same fold on every slip that is about a thing -->
  {#snippet notes()}{#if t}{const l = $derived(t.notes)}<Fold name="Notes" holds={l.items.length ? `${l.items.length}` : 'None'} bind:open={() => opened('notes'), (o) => unfold('notes', o)}><Notes items={l.items} abouts={l.abouts} kinds={NOTES} bind:about={noteOn} bind:draft bind:open={() => t!.noted, (id) => (id ? t!.toNote(id) : (t!.noted = ''))} onwrite={(x, on) => t!.writeNote(x, on)} onanswer={(id, x) => t!.answerNote(id, x)} onagain={(id, x) => t!.changeNote(id, x)} onkind={(id, k) => t!.callNote(id, k)} ontake={(id) => t!.takeNote(id)} /></Fold>{/if}{/snippet}
  <!-- the nib in hand and its colours: the same on paper and on cloth. Only paper has colours to fetch from. -->
  {#snippet nib(fetches: boolean)}{#if t}<Nib color={t.color} size={t.size[t.tool as 'pen']} scale={marking} crayon={t.tool === 'crayon'} rubs={t.tool === 'eraser'} onsize={(x) => (t!.size = { ...t!.size, [t!.tool]: x })} />
    {#if t.tool !== 'eraser'}<Paints colors={t.few(5, true).map(named)} color={t.color} onpick={(c) => (t!.color = c)} />
      <Fold name="All the colours" holds={named(t.color)[0]} dot={t.color} bind:open={() => opened('colours'), (o) => unfold('colours', o)}><Paints colors={CRAYONS} color={t.color} fetching={fetches && t.fetching} onpick={(c) => (t!.color = c)} onfetch={() => fetches && (t!.fetching = !t!.fetching)} /></Fold>{/if}{/if}{/snippet}
  <!-- what a garment is called, and what kind of thing it is: the same two wherever a garment is in front of you -->
  {#snippet makings()}{#if t?.makings.length}<Fold name={t.side === 'back' ? 'How the back is made' : 'How the front is made'} holds={makingSaid()} bind:open={() => opened('making'), (o) => unfold('making', o)}>{#each t.makings as m (m.id)}<Segments flat label={m.name} options={m.choices} value={m.value} onpick={(c) => t!.make(m.id, c)} />{#if m.why}<p>{m.why}</p>{/if}{/each}<p>None of these changes the outline of the garment. The drawer Cut line does that.</p></Fold>{/if}{/snippet}
  {#snippet what(g: { name: string; kind: Kind })}<Field label="Its name" value={g.name} onset={(v) => t!.name('garment', v)} /><Segments flat label="What is it?" options={KIND} value={g.kind} onpick={(k) => t!.callIt(k)} />{/snippet}
  <!-- what only a person can know of a drawing that goes on past the waist -->
  {#snippet oneOrTwo(two: { names: string })}<Segments flat label="One, or two?" options={[{ id: 'one' as const, name: 'One dress' }, { id: 'two' as const, name: two.names }]} value={t?.found?.as ?? 'one'} onpick={(x) => t!.partAs(x)} />{#if t?.found?.as === 'two'}<p class="does">Drag the blue thread to where one ends and the other begins.</p>{/if}{/snippet}
  <!-- what a garment, or one piece of it, is made of: the same three choices wherever they are made -->
  {#snippet stuff(m: Made, pick: (x: PieceMade) => void)}
    <Segments flat label="Change its" options={[{ id: 'colour', name: 'Dye' }, { id: 'cloth', name: 'Cloth' }, { id: 'print', name: 'Print' }]} value={part} onpick={(k) => (part = k as typeof part)} />
    {#if part === 'colour'}<div class="colours">{#each CRAYONS as [name, c] (c)}<Swatch small {name} image={swatch(m, { colour: c })} on={m.colour === c} onclick={() => pick({ colour: c })} />{/each}</div>
    {:else if part === 'cloth'}<div class="cloths">{#each CLOTHS as c (c.id)}<Swatch name={c.name} image={swatch(m, { cloth: c.id })} on={m.cloth === c.id} onclick={() => pick({ cloth: c.id })} />{/each}</div>
    {:else}<div class="cloths">{#each [...PRINTS, ...(t?.prints ?? [])] as p (p.id)}<Swatch name={p.name} image={swatch(m, { print: p.id })} on={m.print === p.id} onclick={() => pick({ print: p.id })} />{/each}</div>
      <!-- the print that is chosen: one of your own has a name and a size, and one of the library can become one -->
      {const mine = $derived(t?.prints.find((p) => p.id === m.print))}{const lent = $derived(PRINTS.find((p) => p.id === m.print && p.marks.length))}
      {#if mine}<Field label="The print’s name" value={mine.name} onset={(v) => t!.changePrint(mine.id, { name: v })} /><Segments flat label="One repeat is" options={SIZES.filter((s) => s.big || s.id === `${mine.times}`)} value={`${mine.times}`} onpick={(k) => t!.changePrint(mine.id, { times: +k })} />
      {:else if lent}<Button onclick={() => t!.ownPrint(lent, pick)}>Make it a print of my own</Button>{/if}
      {#each t?.prints.filter((p) => !p.used) ?? [] as p (p.id)}<Button onclick={() => t!.takePrint(p.id)}>Take {p.name} away</Button>{/each}{/if}
  {/snippet}
  <!-- prints put on once: on the cloth as they are, and the one that is chosen in a frame with its two pins -->
  {#snippet laidOn(s: Table)}{const M = INK_W / PAGE.w}<clipPath id="cloth-edge"><path d={d(s.edge!.map(toInk))} /></clipPath>
    {#each s.now?.cut?.sleeve ? [true, false] : [false] as beyond (beyond)}<!-- a sleeve from the library is not on this sheet: what lies on it shows faintly --><g clip-path={beyond ? undefined : 'url(#cloth-edge)'} opacity={beyond ? 0.3 : 1}>{#each s.placed as { p, over, print } (p.id)}{#if print}{const at = $derived(toInk(p.at))}{const w = $derived(p.wide * M)}<g transform="{over ? `translate(${INK_W}) scale(-1 1) ` : ''}translate({at[0]} {at[1]}) {p.side === 'round' ? '' : `rotate(${p.turn ?? 0})`}">{#each { length: p.side === 'round' ? 2 * Math.ceil(PAGE.w / p.wide / 2) + 1 : (p.row ?? 1) } as _, i (i)}<image href={alone(print)} x={-1.5 * w} y={-1.5 * w} width={3 * w} height={3 * w} transform={p.side === 'round' ? `translate(${(i - Math.ceil(PAGE.w / p.wide / 2)) * w}) rotate(${p.turn ?? 0})` : `translate(${(i - ((p.row ?? 1) - 1) / 2) * w})`} />{/each}</g>{/if}{/each}</g>{/each}
    {#each s.placed.filter((x) => x.picked) as { p, over } (p.id)}{const turnedOver = $derived((q: Pt): Pt => { const [x, y] = toInk(q); return [over ? INK_W - x : x, y] })}{const h = $derived(holdsOf(p, TURN_PIN))}{const f = $derived(frameOf(p).map(turnedOver))}<Thread open={[[...f, f[0]], [[(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2], turnedOver(h.turn)]]} u={units} hand="pin" pins={[{ at: turnedOver(h.size), free: true, corner: true }, { at: turnedOver(h.turn), free: true }]} />{/each}{/snippet}
  {#snippet cutEdge(name: string, e: { piece: string; edge: string }, lines: Pt[][], on: boolean, sewn = false)}<g role="button" tabindex="0" aria-pressed={on} aria-label={name} onkeydown={(k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); t!.piece = ''; t!.cutEdges.choose(e); if (lines[0]) showCloth(lines[0][lines[0].length >> 1]); rolled = false } }}>{#if on || sewn}<path class="hold" d={lines.map((l) => d(l.map(mm), false)).join('')} />{:else}<Thread open={lines.map((l) => l.map(mm))} />{/if}</g>{/snippet}
  {#if t}{const s = $derived(t)}{const g = $derived(t.now)}{const tr = $derived(t.tr)}{const v = $derived(t.view)}{const box = $derived(`left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px`)}{const thin = $derived(s.place === 'pick' || s.place === 'trace')}{const back = $derived(s.place !== 'sketch' && s.place !== 'pick' && s.side === 'back')}{const cutting = $derived(s.place === 'pattern' || s.place === 'pieces')}
    <div class="leaf page under" hidden={!thin} style={box}></div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div bind:this={leaf} class={{ leaf: !cutting, bound: s.place === 'sketch', page: true, tracing: thin, pattern: cutting, grabs: s.tool === 'pin' && s.tools.length > 0 }} hidden={s.place === 'figure' || s.place === 'book'} style={box} onpointerdown={down} onpointermove={(e) => laid.move(e)} onpointerup={(e) => { laid.up(e); if (s.placedNow) rolled = false }} onpointercancel={(e) => laid.up(e, !!s.pieces)} onwheel={(e) => laid.wheel(e)} oncontextmenu={other}>
      {#if s.pieces}{const l = $derived(s.pieces)}{const x = $derived(s.cutEdges)}{const v = $derived(cloth.seen)}{const dot = $derived(cloth.dot)}<svg class="pieces" viewBox="{v.x} {v.y} {v.w} {v.h}" role="img" aria-label="The cut pieces of {g?.name}: {l.pieces.map((p) => p.name).join(', ')}">{#each l.pieces as p, i (i)}{const picked = $derived(twins(p.key) === s.piece)}<g role="button" tabindex="0" aria-pressed={picked} aria-label={p.name} class={{ picked }} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.choose(p.key); showCloth([p.x + p.w / 2, p.y + p.h / 2]) } }}>{#each p.lines as line, j (j)}<path d={d(line.map(([x, y]) => [x * 1000, y * 1000]))} transform="scale(.001)" style:fill={p.made.colour} />{/each}{#if p.placed}<image href={p.placed} x={p.x} y={p.y} width={p.w} height={p.h} preserveAspectRatio="none" />{/if}{#if p.paint}<image href={p.paint} x={p.x} y={p.y} width={p.w} height={p.h} preserveAspectRatio="none" />{/if}{#each p.was ?? [] as line, j (j)}<path class="was" d={d(line.map(([x, y]) => [x * 1000, y * 1000]))} transform="scale(.001)" />{/each}<text x={p.x + p.w / 2} y={Math.max(p.y + p.h, ...(p.was ?? []).flat().map((q) => q[1])) + l.w * 0.04} font-size={l.w * 0.03}>{#each p.says as t, k (k)}<tspan x={p.x + p.w / 2} dy={k ? l.w * LINE : 0}>{t}</tspan>{/each}</text>{#if s.piecesNoted.has(twins(p.key))}<circle class="halo" cx={p.x + p.w / 2} cy={p.y + p.h / 2} r={l.w * 0.022} /><circle class="noted" cx={p.x + p.w / 2} cy={p.y + p.h / 2} r={l.w * 0.022} />{/if}</g>{/each}{#if s.daub}<path class={{ daub: true, rub: !s.daub.colour }} d={d(s.daub.line.map(([x, y]) => [x * 1000, y * 1000]))} transform="scale(.001)" style:fill={s.daub.colour} />{/if}
        {#if s.tool === 'pin'}<g class="edges" transform="scale(.001)">{#each x.quiet as q (`${q.e.piece}/${q.e.edge}`)}{@render cutEdge(q.name, q.e, q.lines, false)}{/each}{#if x.mate}{@render cutEdge(`${x.mate.name}, sewn to the chosen edge`, x.mate.e, x.mate.lines, false, true)}{/if}{#if x.chosen}{@render cutEdge(x.chosen.name, x.chosen.e, x.chosen.lines, true)}{/if}
          {const says = $derived(x.labels(dot, only ? inRoom(v, { x: rect.x + SIDES / 2, y: rect.y + HEAD, w: rect.w - SIDES, h: rect.h - ENDS }, dot, room) : v))}{#each [x.mate, x.chosen] as q, i (i)}{#if q}{const say = $derived(says.find((n) => n.of === q))}<Thread open={q.lines.map((r) => r.map(mm))} sewn={!i} u={dot * 1000} hand={i ? 'pin' : 'rest'} pins={i ? x.chosen!.heads.map((p) => ({ free: true, picked: p.picked, at: mm(p.at) })) : []} says={say && { at: mm(say.at), text: say.text }} />{/if}{/each}</g>{/if}{#if s.joins.length}{const tags = $derived(tagged(s.joins.flatMap((m) => toTag(m.edges.map((e) => ({ e: e.e, lines: e.lines, out: e.label.out }))).map((x) => ({ n: m.n, ...x }))), 8 * dot))}<g class="joins" transform="scale(.001)" aria-hidden="true"><Thread open={s.joins.flatMap((m) => m.edges.flatMap((e) => e.lines.map((r) => r.map(mm))))} sewn u={dot * 1000} tags={tags.map((x) => ({ n: x.n, at: mm(x.at) }))} /></g>{/if}</svg>{/if}
      <svg viewBox="{v.x} {v.y} {v.w} {v.h}" aria-hidden="true" style:display={s.place === 'pieces' ? 'none' : undefined}>{#each s.forms as l, i (i)}<path class="body form" d={d(l.map(toInk), false)} />{/each}<g transform={back ? `translate(${INK_W}) scale(-1 1)` : undefined}><path class="body" d={d(s.croquis.map(toInk))} /></g>{#if back}<path class="body spine" d="M{INK_W / 2} 300V690" />{/if}</svg>
      <canvas bind:this={under} width={INK_W} height={INK_H} hidden={cutting}></canvas><canvas bind:this={over} width={INK_W} height={INK_H} hidden={cutting} aria-label="Your drawing"></canvas>
      <svg viewBox="{v.x} {v.y} {v.w} {v.h}" aria-hidden="true">
        {#if s.edge && (s.place === 'trace' || s.place === 'pattern')}{#if s.place === 'pattern'}<path class="cloth" d={d(s.edge.map(toInk))} style:fill={g?.made.colour} />{#if s.placed.length}{@render laidOn(s)}{/if}{/if}<Thread line={s.edge.map(toInk)} marks={{ lines: s.said.lines.map((l) => l.map(toInk)), dots: s.said.dots.map(toInk) }} pins={s.pins.map((p) => ({ ...p, at: toInk(p.at) }))} u={units} hand={s.tool === 'pin' || s.tool === 'edge' ? s.tool : 'rest'} />{/if}
        {#each s.seams as x (x.id)}<path class={{ stitch: true, loose: !!x.why, picked: x.picked }} d={d(x.line, false)} />{/each}
        {#if s.place === 'pick' && s.found}<path class="glow" d={d(s.found.outline.map(toInk))} />{#if s.found.two && s.found.as === 'two'}<path class="found beyond" d={d(s.found.two.other.map(toInk))} />{/if}<path class="found" d={d(s.found.outline.map(toInk))} />{#if s.parting}{const [a, b] = $derived(s.parting)}<path class="parting" d="M{a} {b}H{s.found.two!.to}" />{/if}{/if}
        {#if s.live.length > 2}<path class={s.place === 'pick' ? 'wide' : 'redrawn'} d={d(s.live, false)} />{/if}
      </svg>
      <div class="tag" hidden={only}><Tag>{s.place === 'sketch' ? `${s.title} · page ${s.leaf.n} of ${s.leaf.of}` : s.place === 'pick' ? (s.found ? `${kindSaid(s.found.kind).a}. Tap another to change` : 'Tap the garment you want to work on') : s.place === 'pieces' ? `${g?.name}, pieces${s.tool === 'pin' ? ' · moving an edge' : ''}` : `${g?.name}${s.place === 'pattern' ? ', pattern' : tr && tr.n > 1 ? `, try ${tr.n}` : ''}, ${s.side}${s.tool === 'pin' ? ' · moving pins' : s.tool === 'edge' ? ' · drawing the edge again' : s.tool === 'scissors' ? ' · cutting a seam' : ''}`}</Tag></div>
      {#if s.place === 'trace' || s.place === 'pattern'}<Corner label="Turn over to the {s.side === 'front' ? 'back' : 'front'}" word={s.side === 'front' ? 'Back' : 'Front'} onclick={turnOver} />{/if}
      {#if s.place === 'sketch'}{const l = $derived(s.leaf)}{#if l.from}<Corner left word="Before" label="The page before: {l.from}" onclick={() => void turnPage(-1)} />{/if}{#if l.to || l.fresh}<Corner word={l.to ? 'Next' : 'New'} label={l.to ? `The next page: ${l.to}` : 'A new page, for a new outfit'} onclick={() => void turnPage(1)} />{/if}{/if}
      {#if s.next?.at}{const n = $derived(s.next)}<!-- svelte-ignore a11y_no_static_element_interactions --><div class="on there" style="left:{((n.at![0] - v.x) / v.w) * 100}%;top:min({((n.at![1] - v.y) / v.h) * 100}%, calc(100% - 92px))" onpointerdown={(e) => e.stopPropagation()}><Next disabled={!!n.no} onclick={n.go}>{n.says}</Next></div>{/if}
      <!-- the foot of the sheet: the way back on the left, pointing left, and the way on beside it, pointing right -->
      {#if s.place !== 'figure' && s.place !== 'book' && !only}<!-- svelte-ignore a11y_no_static_element_interactions --><div class={['on', { lane: s.place === 'trace' || s.place === 'pattern' }]} onpointerdown={(e) => e.stopPropagation()}>{@render wayBack(narrow || tall || cutting)}{#if s.next && !s.next.at}{const n = $derived(s.next)}<Next disabled={!!n.no} onclick={n.go}>{n.says}</Next>{/if}</div>{/if}
    </div>

    {#if s.offer}{const o = $derived(s.offer)}<AtHand label="At this {o.of}" room={room.x + room.w + 8} at={onScreen(o.at)}>{#each o.can as c (c.id)}<Tool icon={CAN[c.id]} label={c.says} word={c.name} on={c.on} disabled={c.no} onclick={() => { c.go(); s.putAway() }} />{/each}</AtHand>{/if}

    {#if s.place === 'book'}
      <div class="book" style="left:{rect.x + rect.w / 2}px;top:{rect.y}px">
        <div class="head"><Tag>Notebook</Tag></div>
        <Shelf label="Outfits" across={narrow ? 2 : 3}>{#each outfits as o (o.id)}<Tile tall name={o.name} image={o.image} onclick={() => s.toOutfit(o.id)} />{/each}<Tile tall name="A new outfit" onclick={() => s.newOutfit()} /></Shelf>
        <p>Every outfit in this notebook. Tap one to open it: at its pages while you draw, and on the figure once something is cut.</p>
      </div>
    {/if}
    {#if !narrow}<div class="trail"><Trail label="Where you are" steps={s.whereabouts} show={tall ? 4 : 6} onpick={(n) => s.climb(n)} /></div>{/if}
    {#if s.place === 'figure' || s.place === 'book'}<div class="wayback" style="left:{foot.x}px;top:{foot.y}px">{@render wayBack(narrow || tall)}</div>{/if}

    {#if s.place !== 'book'}<div class="tools">{#if s.tools.length}<Bar label="Tools" flat={narrow}>
      {#each s.tools as id (id)}{#if id === 'pin' && s.tools.length > 2}<hr />{/if}<Tool icon={TOOLS[id].icon} label={TOOLS[id].name} on={s.tool === id} onclick={() => { s.tool = id; s.cutEdges.letGo(); toolRolled = false }} />{/each}
    </Bar>{/if}<div class="pair"><Bar label="Take back" flat><Tool icon={Undo} label="Undo" disabled={!s.undoable} onclick={() => s.undo()} /><Tool icon={Redo} label="Redo" disabled={!s.redoable} onclick={() => s.redo()} /></Bar>{#if sheet}<Bar label="The page" flat><Tool icon={Maximize} label="Only the page" on={only} onclick={() => (only ? laid.whole() : laid.lay())} /></Bar>{/if}</div></div>{/if}
    {#if only && s.marks && s.tools.length}<div class="beside"><Strip flat={narrow} color={s.color} size={s.size[s.tool as 'pen']} scale={marking} rubs={s.tool === 'eraser'} colors={s.few(narrow ? 4 : 5).map(named)} box={CRAYONS} fetching={s.fetching} onsize={(x) => (s.size = { ...s.size, [s.tool]: x })} onpick={(c) => (s.color = c)} onfetch={s.pieces ? undefined : () => (s.fetching = !s.fetching)} /></div>{/if}
    {#if inset}<div class="inset" style="left:{inset.x}px;top:{inset.y}px;width:{inset.w}px;height:{inset.h}px"></div>{/if}
    {#if only}<div class="head-of"><Tag>{s.place === 'sketch' ? s.title : s.place === 'pick' ? 'Tracing paper' : s.place === 'pieces' ? `${g?.name}, pieces` : `${g?.name}, ${s.side}`}{laid.times > 1.05 ? ` · ${laid.times.toFixed(1)} times as large` : ''}</Tag><Button onclick={() => laid.whole()}>Whole page</Button></div>{/if}

    <div class="near" inert={only}>
      <div class="piles"><Sheets label="Your sheets" {piles} here={s.here} row={narrow || tall} onpick={(id) => s.goto(id)} /></div>
      {#if !s.mat && s.place !== 'book'}<div class="pads"><Pad name="Paper" onclick={() => s.add()} />{#if !s.blank}<Pad name="Tracing paper" tracing on={s.place === 'pick'} onclick={() => s.go(s.place === 'pick' ? 'sketch' : 'pick')} />{/if}</div>{/if}
    </div>

    <!-- the slips share what the drawers leave, and each rolls up by itself; the drawers stay at the foot, whole -->
    <div class={{ slip: true }} inert={only}><div class={{ slips: true, trace: s.place === 'trace' }}>
      {#if s.place === 'pick'}
        <Card title="Tracing paper" bind:rolled>
          {#if s.found?.two}{const two = $derived(s.found.two)}{#if s.found.sure}<Fold name="One, or two?" holds={s.found.as === 'two' ? two.names : 'One dress'} bind:open={() => opened('two'), (o) => unfold('two', o)}>{@render oneOrTwo(two)}</Fold>{:else}{@render oneOrTwo(two)}{/if}{:else if s.found && !s.found.asks}<Segments flat label="What is it?" options={KIND} value={s.found.kind} onpick={(k) => s.callFound(k)} />{/if}{#if s.found?.asks}<Segments flat label="Skirt, or trousers?" options={KIND.filter((k) => HUNG.includes(k.id))} value={s.found.kind} onpick={(k) => s.callFound(k)} /><p class="does">A line runs down the middle. It can be a seam, or the place where two legs part.</p>{/if}{#if s.found}<Button onclick={() => s.wipe()}>Choose nothing</Button>{/if}
          <p class="does">Tap a garment to choose it, and tap another to change. You can also scribble over just the part you mean.</p>
        </Card>
      {:else if s.tools.length && !s.pieces}
        <Card title={TOOLS[s.tool].name} dot={s.tool === 'pen' || s.tool === 'crayon' ? s.color : undefined} bind:rolled={toolRolled}>
          {#if s.marks}{@render nib(true)}
          {:else if s.tool === 'scissors'}<p class="does">{TOOLS[s.tool].does}</p>{#if s.seam}{const x = $derived(s.seams.find((q) => q.picked))}{#if x?.why}<p>This seam is not sewn. {x.why}</p>{/if}<Button onclick={() => s.takeSeam()}>Take this seam out</Button>{:else if s.seams.some((q) => q.why)}<p>A dotted seam is not sewn: the edge has changed under it. Tap it to see why.</p>{/if}
          {:else if s.pin}{const q = $derived(s.pin)}<Segments flat label="The thread at this pin" options={[{ id: 'smooth', name: 'Smooth' }, { id: 'corner', name: 'Corner' }]} value={q.corner ? 'corner' : 'smooth'} onpick={(c) => s.pinCorner(c === 'corner')} /><Button pressed={q.alone} disabled={!s.twin.can} onclick={() => s.pinAlone()}>Alone</Button><Button icon={Pin} disabled={!s.spare} onclick={() => s.takePin()}>Take this pin out</Button>{#if s.pinNote}{const n = $derived(s.pinNote)}<Button onclick={() => s.toNote(n)}>Read its note</Button>{/if}<p class="does">{q.id === 'mid' || q.id === 'low' ? 'A pin on the middle line stays, and only moves up and down.' : q.alone ? (s.twin.can ? 'It moves alone. Tap Alone again and it goes back to its twin.' : 'It moves alone, and has no twin on the other side.') : `It moves with its twin on the other side. Alone lets it go its own way.${s.spare ? '' : ' It stays: it holds the shape.'}`}</p>
          {:else}<p class="does">{TOOLS[s.tool].does}</p>{#if s.side === 'back'}<p class="does">From behind, only the {topOf(g?.kind)} and the hem are free. Crosses are sewn to the front.</p>{/if}{/if}
        </Card>
      {/if}
      {#if s.place === 'trace' && g && tr}
        <Card yours title={tr.n > 1 ? `${g.name}, try ${tr.n}` : g.name}>
          {#if s.why}<p class="does">{s.why}</p>{/if}
          {@render makings()}{@render notes()}<Fold name="More" holds="A new try, its name" bind:open={() => opened('more'), (o) => unfold('more', o)}><Button onclick={() => s.again()}>Try again on a new sheet</Button>{#if s.side === 'front'}<Button pressed={s.alike} onclick={() => s.match()}>Both sides alike</Button>{/if}<Slider label="Shows through" min={0} max={100} value={s.through} onchange={(x) => (s.through = x)} />{@render what(g)}{@render toss()}</Fold>
        </Card>
      {:else if s.pieces && g}
        {#if s.tool === 'pin' && s.cutEdges.chosen}{const x = $derived(s.cutEdges)}{const c = $derived(x.chosen!)}
          <Card yours title={c.name} bind:rolled>
            <p class="does">{c.says}</p>
            {#if x.mate}<p class="does">It is sewn to the {x.mate.name.replace(': ', ', ').toLowerCase()}, in cross stitches. {x.pair ? 'Both sides of the garment are altered alike.' : 'Only this side is altered: the two sides of the pattern are not alike.'}</p><Button disabled={!c.moved || x.level} onclick={() => x.otherToo()}>Move the other edge as well</Button>{/if}
            {#if x.pin && !x.pin.end}<Button icon={Pin} onclick={() => x.takePin()}>Take this pin out</Button>{/if}
            <Button disabled={!c.moved} onclick={() => x.asDrafted()}>As it was drafted</Button>
            <p class="does">Drag a pin and the edge follows. Tap the thread to put a pin in.</p>
          </Card>
        {:else if s.chosen}{const mine = $derived(s.pieces.pieces.filter((p) => twins(p.key) === s.piece))}
          <Card yours title="{g.name}: {mine[0]?.name.toLowerCase()}" bind:rolled>
            <p>{mine.length > 1 ? 'This piece and its twin are made alike.' : 'One piece.'} {s.chosen.own ? 'What it has of its own stays when the garment is dyed again.' : 'It is made as the garment, until something is chosen here.'}</p>
            {#if s.joins.length}<Fold name="Sewn to" holds={`${s.joins.length} ${s.joins.length > 1 ? 'seams' : 'seam'}`} bind:open={() => opened('sewn'), (o) => unfold('sewn', o)}><p>Two edges with the same number are sewn together. A dart is sewn to itself. An edge without stitches is free.</p><ul class="seams">{#each s.joins as m (m.n)}<li><b>{m.n}</b><span>{m.name[0].toUpperCase() + m.name.slice(1)}, to {m.to}</span></li>{/each}</ul></Fold>{/if}
            {@render stuff(s.chosen.made, (x) => s.dressPiece(x))}
            <Button disabled={!s.chosen.own} onclick={() => s.dressPiece()}>As the garment</Button>
            <p class="does">A piece of another cloth looks like that cloth and falls like it.</p>
            {@render notes()}
          </Card>
        {:else}
          <Card yours title="{g.name}, pieces" bind:rolled>
            <p>The {s.pieces.pieces.length} pieces it is sewn from, lying flat.</p>
            <Button onclick={() => s.watch(matchMedia('(prefers-reduced-motion: reduce)').matches)}>Watch it being sewn</Button><Button onclick={() => s.printOut()}>Print the pattern</Button>
            {#if s.tool === 'pin'}<p class="does">Tap a blue edge to change it. Tap the cloth to choose the whole piece. The {topOf(g.kind)} and the hem are changed on the pattern.</p>{:else}<p class="does">Tap a piece to see where it is on the figure, and to give it a cloth of its own. Draw on it, and the figure wears the paint.</p>{/if}
            {#if s.tool !== 'pin'}{@render nib(false)}{/if}
            {#if s.sizes}{const z = $derived(s.sizes)}<Fold name="Measurements" holds={z.changed.length > 1 ? `${z.changed.length} are changed` : z.changed.length ? `${z.changed[0].name} ${z.changed[0].cm} cm` : 'The figure’s'} bind:open={() => opened('sizes'), (o) => unfold('sizes', o)}>
              <p>Slide one, and see which pieces change. The pale line is the piece as the figure wears it.</p>
              {#each z.list as x (x.id)}<Slider label={x.name} says="{pull?.id === x.id ? pull.cm : x.cm} cm" min={x.least} max={x.most} step={0.5} value={pull?.id === x.id ? pull.cm : x.cm} onchange={(cm) => { pull = { id: x.id, cm }; s.pull(x.id, cm) }} onlet={(cm) => { pull = undefined; s.measure(x.id, cm) }} />{/each}
              {#if z.why}<p>{z.why}</p>{:else if z.waiting}<p>Fetching what is needed to cut for them.</p>{/if}
              <Button disabled={!z.changed.length} onclick={() => s.measure()}>As the figure</Button></Fold>{/if}
            <Fold name="Paper" holds={PAPERS.find((p) => p.id === s.paper)!.name} bind:open={() => opened('paper'), (o) => unfold('paper', o)}><p>The pattern is printed at life size, over as many pages as it takes. This is the paper in your printer.</p><Segments flat label="Paper" options={[...PAPERS]} value={s.paper} onpick={(k) => (s.paper = k)} /></Fold>
            {@render notes()}
            <Fold name="More" holds="Throw away" bind:open={() => opened('more'), (o) => unfold('more', o)}>{@render toss()}</Fold>
          </Card>
        {/if}
      {:else if s.place === 'pattern' && s.placedNow}{const o = $derived(s.placedNow)}
        <Card yours title="{o.name}, put on once" bind:rolled>
          <p class="does">Drag it to move it. The pin at its corner makes it larger, the one above turns it. It runs on over the seams.</p>
          <Segments flat label="Where it is seen" options={[{ id: 'front', name: 'Front' }, { id: 'back', name: 'Back' }, { id: 'round', name: 'All round' }]} value={o.p.side} onpick={(k) => s.movePut({ side: k as 'front' })} />
          {#if o.p.side === 'round'}<p>As many go round as there is room for, in whole ones, on the sleeves as well.</p>{:else}<Segments flat label="Side by side" options={[1, 2, 3, 5, 8, 12].concat([1, 2, 3, 5, 8, 12].includes(o.p.row ?? 1) ? [] : [o.p.row!]).toSorted((a, b) => a - b).map((n) => ({ id: `${n}`, name: `${n}` }))} value={`${o.p.row ?? 1}`} onpick={(k) => s.movePut({ row: +k })} />{/if}
          <Button disabled={!o.p.turn} onclick={() => s.movePut({ turn: 0 })}>Stand it straight</Button><Button onclick={() => s.takeOff()}>Take it off</Button>
        </Card>
      {:else if s.place === 'pattern' && g?.cut}
        <Card yours title="{g.name}, pattern" bind:rolled>
          <p>{s.cutFrom > 1 ? `Cut from try ${s.cutFrom}. ` : ''}The figure wears every change.</p>
          <Fold name="What it is made of" holds={madeSaid(g.made)} dot={g.made.colour === 'drawing' ? undefined : g.made.colour} bind:open={() => opened('made'), (o) => unfold('made', o)}>{@render stuff(g.made, (x) => s.dress(x))}</Fold>
          <Fold name="Prints put on once" holds={g.placed?.length ? `${g.placed.length}` : 'None'} bind:open={() => opened('once'), (o) => unfold('once', o)}>{#each g.placed ?? [] as p, i (p.id)}<Button onclick={() => s.choosePut(p.id)}>{[...PRINTS, ...s.prints].find((q) => q.id === p.print)?.name}, {i + 1}</Button>{/each}<div class="cloths">{#each [...s.prints, ...PRINTS].filter((p) => p.marks.length) as p (p.id)}<Swatch name={p.name} image={stamp(p, g.made.colour)} on={false} onclick={() => { s.putOn(p.id); rolled = false }} />{/each}</div><p class="does">One picture at one place, and not all over the cloth.</p></Fold>
          {@render makings()}{@render notes()}<Fold name="More" holds="Its name, its sides" bind:open={() => opened('more'), (o) => unfold('more', o)}>{#if s.side === 'front'}<Button pressed={s.alike} onclick={() => s.match()}>Both sides alike</Button>{/if}{@render what(g)}{#if g.was}<Button onclick={() => s.before()}>Swap with the pattern before</Button>{/if}{@render toss()}</Fold>
        </Card>
      {:else if s.place === 'figure'}
        <Card title="{s.onTable.name}, worn" bind:rolled>
          {#if s.worn.length}<Fold name="What is worn" holds={s.worn.toReversed().map((x) => x.name).join(', ')} bind:open={() => opened('over'), (o) => unfold('over', o)}><Order label="What goes over what" first="Outermost" last="Next to the skin" items={s.worn.toReversed().map((x) => ({ id: x.id, name: x.name, image: s.thumb({ edge: frontOf(x.cut!.edge), dye: x.made.colour }) }))} chosen={s.garment} onpick={(id) => (s.garment = id)} onmove={(a, b) => s.relayer(a, b)} />
            {#if g?.cut && s.onTable.wears.includes(g.id)}<div class="row"><Button onclick={() => s.toPattern(g.id)}>To its pattern</Button><Button onclick={() => s.wear(g, false)}>Take off</Button></div>{/if}</Fold>
          {:else if wardrobe.length}<p>Nothing is on.</p>{/if}
          {#if wardrobe.length}<Shelf label="Wardrobe" across={3}>{#each wardrobe as w (w.garment.id)}<Tile name={w.garment.name} image={w.image} on={w.on} onclick={() => s.wear(w.garment, !w.on)} />{/each}</Shelf><p class="does">The wardrobe. Tap a garment to put it on, and again to take it off.</p>
          {:else}<p>The wardrobe is empty. Trace a garment and cut its pattern, and it hangs here for any outfit.</p>{/if}
          {#if s.walking}<Slider label="Wind" min={0} max={100} value={s.air * 100} onchange={(x) => s.setAir(x / 100)} />{/if}
          {@render notes()}<Fold name="More" holds="Its name" bind:open={() => opened('more'), (o) => unfold('more', o)}><Field label="The outfit’s name" value={s.onTable.name} onset={(v) => s.name('outfit', v)} />{@render toss()}</Fold>
        </Card>
      {:else if s.place === 'book' && s.books}{const k = $derived(s.books)}
        <Card yours title={k.title} bind:rolled>
          <Fold name="Notebooks" holds={k.list.length > 1 ? `${k.list.length} on the shelf` : 'Only this one'} bind:open={() => opened('shelf'), (o) => unfold('shelf', o)}><Shelf label="The shelf" across={3}>{#each k.list as v (v.id)}<Tile tall name={v.name} image={v.id === k.here ? outfits[0]?.image : v.cover} on={v.id === k.here} onclick={() => void k.take(v.id)} />{/each}<Tile tall name="A new notebook" onclick={() => void k.begin()} /></Shelf>
          {@render openBook()}
          <p>A notebook from a file gets a place of its own here. This one stays as it is.</p></Fold>
          <Fold name="More" holds="Its name" bind:open={() => opened('more'), (o) => unfold('more', o)}><Field label="This notebook’s name" value={k.title} onset={(v) => void k.rename(v)} /></Fold>
        </Card>
      {:else if s.place === 'sketch'}
        <Card yours title={s.title} bind:rolled>
          {#if s.blank}<p>How does the figure stand?</p>{@render poses()}{:else}<Fold name="One more page" holds="In any pose" bind:open={() => opened('poses'), (o) => unfold('poses', o)}>{@render poses()}<p class="does">One more page for {s.onTable.name}, with the figure standing so. This one stays as it is.</p></Fold>{/if}
          {#if s.paperPage}<Fold name="On paper" holds="The photo" bind:open={() => opened('on paper'), (o) => unfold('on paper', o)}>{#if opened('on paper')}<img class="photo" src={s.paperPage} alt="The page of paper this was drawn on" />{/if}</Fold>{/if}
          {@render notes()}<Fold name="More" holds="Its name" bind:open={() => opened('more'), (o) => unfold('more', o)}><Field label="The outfit’s name" value={s.onTable.name} onset={(v) => s.name('outfit', v)} />{@render toss()}</Fold>
        </Card>
      {/if}</div>
      <div class="chest"><Drawers label="The notebook" drawers={[...(s.shapes.length ? [{ id: 'shapes' as const, name: 'Cut line', icon: Shapes, holds: s.shapes.map((l) => l.name).join(', ') }] : []), { id: 'files' as const, name: 'In and out', icon: Camera, holds: 'Notebook, photo' }, { id: 'door' as const, name: 'Assistant', icon: DoorOpen, holds: s.door.front }, { id: 'basket' as const, name: 'Basket', icon: Basket, holds: s.basket.length ? `${s.basket.length} thrown away` : 'Empty' }, ...(s.kept ? [{ id: 'records' as const, name: 'Records', icon: Library, holds: 'Kept in SRS' }] : [])]} bind:open={drawer}>{#snippet children(id)}
        {#if id === 'shapes'}{const lib = $derived(s.shapes.find((l) => l.id === shelf) ?? s.shapes[0])}{#if s.shapes.length > 1}<Rail flat label="Which shapes" options={s.shapes} value={lib.id} onpick={(x) => (shelf = x)} />{/if}{#if lib?.shapes.length}<Shelf label={lib.name} across={4}>{#each lib.shapes as x (x.id)}<Tile name={x.name} image={x.image} on={x.on} onclick={() => s.putShape(lib.id, x.id)} />{/each}</Shelf><p>{lib.id === 'sleeve' ? 'Tap one and both sleeves are cut to it, whatever was drawn down the arm. As drawn goes back to the drawing, and None leaves the arms bare.' : 'Tap one and the line you cut along takes this shape, on both sides. Its pins can then be moved like any others, and Undo takes it back.'}</p>{/if}
          {#if lib?.id === 'sleeve' && !lib.shapes.length}<p>Sleeves are cut with the pattern, and chosen there: short, long, bell, puff and more.</p>{#if s.next}<Button disabled={!!s.next.no} onclick={s.next.go}>{s.next.says}</Button>{/if}{/if}
          {#if s.hems && (lib?.id === 'hem' || lib?.id === 'edge')}<Shelf label="How the hem is cut" across={3}>{#each s.hems.list as x (x.id)}<Tile name={x.name} image={x.image} on={x.on} onclick={() => s.cutHem(x.id)} />{/each}</Shelf>
            {#if s.hems.wide}<Segments flat label="One repeat is" options={[3, 5, 8, 12].map((n) => ({ id: String(n), name: `${n} cm` }))} value={s.hems.wide} onpick={(x) => s.widen(x)} />{/if}<p>One repeat goes all the way round, front and back. Its tips reach the hem as it was drawn. Plain takes it off.</p>{/if}
        {:else if id === 'basket'}{#if s.basket.length}<Shelf label="Thrown away" across={3}>{#each s.basket as x (x.id)}<Tile tall name={x.name} image={x.image} onclick={() => s.takeOut(x.id)} />{/each}</Shelf><p>Tap one and it is back where it was, worn where it was worn.</p>{:else}<p>Nothing is thrown away. What you throw away lies here until you take it out again.</p>{/if}
        {:else if id === 'records'}{const r = $derived(s.records)}{const c = $derived(r.card)}{const go = $derived(c && s.sheetOf(c.type, c.key))}
          <p role="status">{r.wrong || (!c ? 'Fetching the records.' : `This notebook is ${r.tally.records} records. ${r.tally.faults ? `SRS finds ${r.tally.faults === 1 ? 'one thing' : `${r.tally.faults} things`} wrong with them.` : 'SRS finds nothing wrong with them.'} Tap a name to go on to its record.`)}</p>
          {#if c}<Index kind={c.type} name={c.name} says={c.says} rows={r.rows} foot="Record {c.id}" onpick={(x) => r.pick(x)} />{#if r.before}<Button onclick={() => r.back()}>The record before</Button>{/if}{#if go}<Button onclick={go}>Go to its sheet</Button>{/if}{:else if !r.wrong}<div class="room"></div>{/if}
        {:else if id === 'door'}{const d = $derived(s.door)}<p role="status">{d.says}</p>
          {#if d.status === 'online' && d.code}<Field label="Code, good until {d.until}" value={d.code} fixed /><Field label="Address for the assistant" value={d.address} fixed /><Button onclick={() => d.copy()}>Copy the address</Button>{/if}
          {#if d.elsewhere}<Button onclick={() => void d.here()}>Use this tab</Button>{/if}
          {#if d.isOpen}<Button onclick={() => d.shut()}>Shut the door</Button><p>It does what it is asked, by the same steps as you. A slip says what it changed, and Undo takes it back. It cannot draw.</p>
          {:else}<Field label="Relay key, if this page needs one" bind:value={d.key} secret /><Button onclick={() => void d.open()}>Open the door</Button><p>A relay passes the assistant’s messages to this page and keeps none of them. The key stays in this browser.</p>{/if}
        {:else}
        <label class="file"><input type="file" accept="image/*" onchange={(e) => { void usePhoto(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /><span>Add a photo of your notebook</span></label>
        <Button onclick={() => s.out('png')}>Save a picture</Button><Button onclick={() => s.out('glb')}>Save a 3D model</Button>{#if s.kept}<Button onclick={() => s.takeAlong()}>Save the whole notebook</Button>{/if}{#if s.books}{@render openBook()}{/if}<p>{s.kept ? (s.app ? `Your sheets are kept in this app.${s.offline ? ' It opens without the internet too.' : ''}` : 'Your sheets are kept in this browser.') : 'Your sheets cannot be kept here. They last until you close the page.'}</p>{/if}{/snippet}</Drawers></div>
    </div>

    {#if s.place === 'figure'}<div class="foot"><Segments big label="How the figure moves" options={[{ id: 'stand', name: 'Stand' }, { id: 'walk', name: 'Walk' }]} value={s.walking ? 'walk' : 'stand'} onpick={(x) => (s.walking = x === 'walk')} /></div>{/if}
    <div class="says" role="status">{#if s.ready && !s.busy}<Note>{s.ready.name} is ready.{#snippet action()}<Button onclick={() => s.ready?.save()}>Save it</Button>{/snippet}</Note>{:else if s.busy || s.says}{#if s.pointed && !s.busy}<Note>{s.says}{#snippet action()}<Button onclick={() => s.toNote(s.pointed)}>Show me</Button>{/snippet}</Note>{:else}<Note busy={!!s.busy}>{s.busy || s.says}</Note>{/if}{/if}</div>
    {#if photo}<PhotoFit {photo} body={s.still} poses={s.poses} onclose={() => (photo = undefined)} ondone={async () => { const f = photo!, kept = await f.photo().catch(() => undefined); if (photo !== f) return; drawer = ''; photo = undefined; if (f.whole) s.addPages(f.pages(), kept); else s.addPhoto(f.lift(s.still.joints), kept) }} />{/if}
  {:else}<div class="says" role="status"><Note busy={!error}>{error || 'Laying out the paper'}</Note></div>{/if}
</main>

<style>
  h1 { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%) }
  main { position: relative; height: 100%; overflow: hidden; background: var(--top); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
  .stage { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none } .page { position: absolute; touch-action: none; cursor: crosshair } .page > :is(canvas, svg) { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none } .page > svg { overflow: visible } .pattern > svg { overflow: hidden }
  svg path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke } .body { stroke: var(--guide); stroke-width: 1.5 } .form { stroke-width: 1.2; opacity: .8 } .spine { stroke-dasharray: 3 6 } svg .glow { fill: var(--glow) } .beyond { opacity: .6 } .parting { stroke: var(--seam); stroke-width: 6 } .found { stroke: var(--seam); stroke-width: 2.2; stroke-dasharray: 9 4 } .wide { stroke: var(--glow); stroke-width: 42 } .redrawn { stroke: var(--seam); stroke-width: 3.2 } .stitch { stroke: var(--ink); stroke-width: 2; stroke-dasharray: 7 4 } .stitch.loose { stroke-dasharray: 1.5 6; opacity: .7 } .stitch.picked { stroke: var(--pin); stroke-width: 3.2 } svg .cloth { opacity: .8 }
  .book { position: absolute; translate: -50% 0; width: min(460px, calc(100% - 24px)); box-sizing: border-box; padding: 44px 18px 18px; border-radius: 2px; background: var(--grain), var(--paper); color: var(--ink); box-shadow: var(--lift); display: grid; gap: 14px } .book .head { position: absolute; inset: 0 0 auto; display: grid; justify-items: center; translate: 0 -40% }
  .trail { position: absolute; left: 290px; right: 290px; top: 8px; display: flex; justify-content: center; pointer-events: none } .trail > :global(*) { pointer-events: auto } .tall .trail { left: 104px; right: 296px }
  .wayback { position: absolute; translate: 0 -50%; z-index: 1 }
  .tag { position: absolute; top: 0; left: 50%; transform: translate(-50%, -55%); width: max-content; max-width: 100%; pointer-events: none }
  .on { position: absolute; left: 50%; top: 100%; translate: -50% -50%; z-index: 1; display: flex; align-items: center; gap: 10px; width: max-content } .on.there { translate: -50% 10px } .narrow .on:not(.there), .on.lane { translate: -50% 2px } /* on a phone, and under every sheet that turns over, the foot has a lane of its own, clear of the corner */ .on :global(.back), .wayback :global(.back) { min-height: 40px; font-size: .95rem }
  .bound::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 26px; background: linear-gradient(90deg, var(--edge), transparent); opacity: .55; pointer-events: none } /* a page of the notebook goes down into its binding */
  .tracing { background: var(--tracing); box-shadow: 0 0 0 .5px var(--edge), var(--lift); translate: 7px -7px } .tracing::before { content: ''; position: absolute; inset: 0; background: var(--grain); opacity: .6; pointer-events: none }
  .pattern { background: var(--leaf); box-shadow: 0 0 0 .5px var(--edge), var(--lift) } .pattern .body { opacity: .45 } .pattern .form { opacity: .36 }
  .pieces circle { fill: none; vector-effect: non-scaling-stroke; stroke: var(--paper); stroke-width: 5; pointer-events: none } .pieces .noted { stroke: var(--mark); stroke-width: 2.4; stroke-linecap: round; stroke-dasharray: .1 5 }
  .pieces { padding: 34px 8px 52px; box-sizing: border-box; touch-action: none } .page > .pieces { pointer-events: auto; overflow: visible; clip-path: inset(0) } .pieces image { pointer-events: none } .pieces path.daub { stroke: none } .pieces path.rub { fill: var(--mark); opacity: 0.25 } .pieces g { pointer-events: auto; cursor: pointer; outline: none } .pieces path { stroke: var(--mark); stroke-width: 1.5 } .pieces .picked path { stroke: var(--seam); stroke-width: 3 } .pieces g:focus-visible path { stroke: var(--seam); stroke-width: 3 } .pieces g path.was { fill: none; stroke: var(--soft); opacity: 0.55; stroke-width: 1.5; stroke-dasharray: none; pointer-events: none } .pieces text { fill: var(--mark); font-family: var(--hand); text-anchor: middle }
  .pieces .joins { pointer-events: none } .seams { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: var(--text-small) } .seams li { display: flex; gap: 8px; align-items: center } .seams b { flex: none; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--seam); color: var(--paper); font-weight: 600 }
  .pieces .edges path.hold { stroke: transparent; stroke-width: 12 }
  .tools hr { width: 60%; margin: 4px auto; border: 0; border-top: 1px solid var(--thread) } .narrow .tools hr { width: 0; height: 26px; margin: auto 4px; border-top: 0; border-left: 1px solid var(--thread) } .grabs { cursor: grab }
  .tools { position: absolute; left: 12px; top: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px }
  main:not(.narrow, .tall) .tools { align-items: start } .pair { display: flex; gap: 8px } .tall .pair { flex-direction: column; align-items: center }
  .near { position: absolute; left: 12px; bottom: 14px; width: 262px; display: grid; gap: 14px } .piles { max-height: calc(100dvh - 340px); min-width: 0 } .pads { display: flex; gap: 14px }
  .slip { position: absolute; right: 12px; top: 12px; bottom: 12px; width: 264px; display: flex; flex-direction: column; gap: 8px; pointer-events: none } .slips { flex: 1 1 0; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 8px } .slips > :global(*) { flex: none; pointer-events: auto } main:not(.narrow) .slips > :global(:last-child:not(.rolled)) { flex: 0 1 auto; min-height: 130px } .chest { flex: none; max-height: calc(100% - 128px); overflow: auto; pointer-events: auto }
  /* only the page: the table slides away, the tools stay, and the slip of the one in hand, made small */
  .near, .slip { transition: transform .3s ease, opacity .3s ease, visibility .3s } .only :is(.near, .slip) { opacity: 0; visibility: hidden } .only .near { transform: translateX(-280px) } .only .slip { transform: translateX(290px) } .only.narrow .near { transform: translateY(-90px) } .only.narrow .slip { transform: translateY(200px) } @media (prefers-reduced-motion: reduce) { .near, .slip { transition: none } }
  .tools, .head-of { pointer-events: none } :is(.tools, .head-of, .pair) > :global(:not(.pair)) { pointer-events: auto } /* the paper may lie under them, and is drawn on right up to them */
  .inset { position: absolute; z-index: 1; border-radius: 4px; background: var(--top); box-shadow: 0 0 0 3px var(--card), var(--lift) } .stage.small { z-index: 2 }
  .beside { position: absolute; right: 8px; top: 62px } .narrow .beside { top: auto; bottom: 74px; right: 50%; translate: 50% 0 } .head-of { position: absolute; right: 12px; top: 6px; display: flex; align-items: center; gap: 8px } .only .trail { display: none }
  .file { position: relative; display: grid; place-items: center; min-height: var(--touch); padding: 0 14px; border: 1px solid var(--line); border-bottom: 3px solid var(--edge); border-radius: var(--corner); background: var(--card); color: var(--ink); cursor: pointer } .file:hover { background: var(--hover) } .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer } .file:focus-within { outline: 3px solid var(--pin); outline-offset: 2px }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px }
  .colours { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--touch), 1fr)) } .cloths { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px } p { margin: 0; color: var(--soft) }
  .room { height: 38vh } /* the card is on its way, and the drawer opens as deep as it will be */
  .foot { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%) } .says { position: absolute; bottom: 132px; left: 50%; transform: translateX(-50%); width: max-content; max-width: min(400px, calc(100% - 24px)); pointer-events: none; z-index: 2 } .says :global(button) { pointer-events: auto }
  .tall .near { width: auto; right: 300px; grid-template-columns: minmax(0, 1fr) auto; align-items: end } .tall .tag { max-width: none } .narrow .tag { max-width: none; left: 0; transform: translate(0, -55%) } .narrow { --turn: 68px; --turn-foot: 6px; --turn-side: 5px; --turn-size: .82rem } .near:not(:has(.pads)) .piles { max-height: calc(100dvh - 275px) } .tall .near .piles { max-height: 162px } .tall .foot { bottom: 150px } .tall .says { bottom: 250px } .tall .pads { flex-direction: column; gap: 6px }
  .photo { width: 100%; border-radius: 3px }
  .narrow .says { bottom: auto; top: 74px } .narrow .tools { top: auto; bottom: 10px; left: 0; right: 0; flex-direction: row; justify-content: center } .narrow .slip { left: 10px; right: 10px; width: auto; top: auto; bottom: 74px; max-height: 172px; overflow: auto; pointer-events: auto } .narrow .slips { flex: none; overflow: visible } .narrow .foot { bottom: 254px; left: auto; right: 10px; transform: none } .narrow .slip p:not(.does) { display: none } .narrow .chest { max-height: none; overflow: visible }
  .narrow .trace > :global(:nth-child(2)) { order: -1 }
  .narrow .near { bottom: auto; top: 4px; left: 8px; right: 8px; width: auto; display: flex; gap: 10px; align-items: start; --sheet: 52px } .narrow .near .piles { flex: 1; min-width: 0; max-height: none } .narrow .pads { gap: 8px; padding-top: 6px; font-size: var(--text-small) } .narrow .pads :global(button) { flex-direction: column; gap: 8px; text-align: center }
</style>
