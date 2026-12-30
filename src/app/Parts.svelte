<script lang="ts">
  import Corner from '../ui/Corner.svelte'
  import Camera from '@lucide/svelte/icons/camera'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen-line'
  import Figure from '@lucide/svelte/icons/person-standing'
  import Redo from '@lucide/svelte/icons/redo-2'
  import Scissors from '@lucide/svelte/icons/scissors'
  import Shirt from '@lucide/svelte/icons/shirt'
  import Undo from '@lucide/svelte/icons/undo-2'
  import ChevronUp from '@lucide/svelte/icons/chevron-up'
  import Spline from '@lucide/svelte/icons/spline'
  import PinOff from '@lucide/svelte/icons/pin-off'
  import Unlink from '@lucide/svelte/icons/unlink-2'
  import AtHand from '../ui/AtHand.svelte'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Drawers from '../ui/Drawers.svelte'
  import Field from '../ui/Field.svelte'
  import Fold from '../ui/Fold.svelte'
  import Next from '../ui/Next.svelte'
  import Nib from '../ui/Nib.svelte'
  import Note from '../ui/Note.svelte'
  import Index from '../ui/Index.svelte'
  import Notes from '../ui/Notes.svelte'
  import Order from '../ui/Order.svelte'
  import Paints from '../ui/Paints.svelte'
  import Pad from '../ui/Pad.svelte'
  import Pick from '../ui/Pick.svelte'
  import Rail from '../ui/Rail.svelte'
  import Shelf from '../ui/Shelf.svelte'
  import Segments from '../ui/Segments.svelte'
  import Sheets from '../ui/Sheets.svelte'
  import Slider from '../ui/Slider.svelte'
  import Strip from '../ui/Strip.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tile from '../ui/Tile.svelte'
  import Tool from '../ui/Tool.svelte'
  import Trail from '../ui/Trail.svelte'
  import { CRAYONS } from './crayons.ts'
  import { GROUPS, PARTS, STATES } from './guide.ts'
  import Mark from './Mark.svelte'
  import PageMarks from './PageMarks.svelte'
  import Thread from './Thread.svelte'
  import type { Pt } from '../core/geom.ts'
  import { frontOf, lay, pinned, pull } from '../core/edge.ts'
  import { marksOf } from '../core/making.ts'
  import { fromInk, toInk } from '../stage/ink.ts'
  import type { Review } from './review.svelte.ts'
  /** Every part, working, with its number: those in the sketchbook, and those designed for it. */
  let { cloths, review }: { cloths: { id: string; name: string; src: string }[]; review: Review } = $props()
  const pic = (n: string) => `${import.meta.env.BASE_URL}guide/${n}.webp`, none = () => {}
  const TOOLS = [['Pen', Pen], ['Crayon', Crayon], ['Eraser', Eraser], ['Scissors', Scissors]] as const
  const MODES = [{ id: 'page', name: 'Stand' }, { id: 'walk', name: 'Walk' }], PILES = [[{ id: 'o', name: 'Outfit 1', image: pic('outfit-small'), kind: 'paper' }], [{ id: 'a', name: 'Top 1', image: pic('top-small'), kind: 'tracing' }, { id: 'b', name: 'try 2', image: pic('top-small'), kind: 'tracing' }, { id: 'c', name: 'Pattern', image: pic('top-small'), kind: 'pattern' }], [{ id: 'f', name: 'Worn', image: pic('figure'), kind: 'figure' }]] as const
  const CHEST = [{ id: 'wardrobe', name: 'Wardrobe', icon: Shirt, holds: '3 garments' }, { id: 'poses', name: 'Poses', icon: Figure, holds: '4' }, { id: 'files', name: 'In and out', icon: Camera, holds: 'Photo, picture, 3D' }] as const
  /** Trims, drawn as cuttings. */
  const trim = (d: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 60"><rect width="96" height="60" fill="#fff"/><g fill="none" stroke="#535c80" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`)
  const TRIMS = [{ name: 'Ruffle', src: trim('<path d="M4 18H92M4 18Q2 34 8 44Q14 50 20 44Q26 36 32 44Q38 50 44 44Q50 36 56 44Q62 50 68 44Q74 36 80 44Q88 50 92 42V18M20 18Q18 30 20 42M44 18Q46 30 44 42M68 18Q66 30 68 42"/>') }, { name: 'Pleats', src: trim('<path d="M6 14H90M12 14V48L24 44V14M34 14V48L46 44V14M56 14V48L68 44V14M78 14V48L90 44V14"/>') }, { name: 'Tie', src: trim('<path d="M48 26Q30 8 18 16T48 28Q66 8 78 16T48 28M46 30Q40 44 30 52M50 30Q56 44 66 52"/>') }, { name: 'Lace', src: trim('<path d="M4 14H92M4 14V30A11 11 0 0 0 26 30A11 11 0 0 0 48 30A11 11 0 0 0 70 30A11 11 0 0 0 92 30V14"/><circle cx="15" cy="26" r="3"/><circle cx="37" cy="26" r="3"/><circle cx="59" cy="26" r="3"/><circle cx="81" cy="26" r="3"/>') }]
  let written = $state('a key'), cornered = $state(false), lone = $state(false)
  let tool = $state('Pen'), sizes = $state<Record<string, number>>({ Pen: 5, Crayon: 22, Eraser: 30 }), color = $state<string>(CRAYONS[3][1]), fetching = $state(false), held = $state(false), done = $state(3), undone = $state(1), drawer = $state<(typeof CHEST)[number]['id'] | ''>('wardrobe')
  const SKIRT: Pt[] = ((h: Pt[]) => [...h, ...h.toReversed().filter((p) => p[0]).map(([x, y]): Pt => [-x, y])])([[0, 1.36], [0.115, 1.366], [0.165, 1.1], [0.275, 0.62], [0, 0.6]])
  const BOX = ((l: Pt[]) => { const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), x = Math.min(...xs) - 40, y = Math.min(...ys) - 40; return `${x} ${y} ${Math.max(...xs) + 40 - x} ${Math.max(...ys) + 80 - y}` })(SKIRT.map(toInk))
  const MID = toInk([0, 0])[0]
  const at = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform((e.currentTarget as SVGSVGElement).getScreenCTM()!.inverse()); return [p.x, p.y] }
  const WAY = ['Notebook', 'Outfit 2', 'Sketch', 'Dress 1', 'Pattern', 'Pieces']
  let way = $state(WAY.length - 1), worn = $state('dress'), rolled = $state(false), fold = $state(true), busy = $state(true), mode = $state('page'), sheet = $state<'o' | 'a' | 'b' | 'c' | 'f' | 's' | 'g'>('b'), laying = $state(false), edge = $state.raw(pinned(SKIRT, 'skirt')), said = $derived(marksOf('skirt', { waist: 'band', pleats: 'darts', slit: 'right' }, 'front', frontOf(edge))), line = $state<Pt[]>([]), pin = $state(''), hand = $state<'pin' | 'edge'>('edge'), part = $state('colour'), both = $state(true), cut = $state('Cotton'), size = $state(40), kind = $state('skirt'), shelf = $state('all'), order = $state([{ id: 'top', name: 'Top 1', image: pic('top-small') }, { id: 'dress', name: 'Dress 1', image: pic('dress-small') }, { id: 'skirt', name: 'Skirt 1', image: pic('skirt-small') }]), top = $state('top')
  const KINDS28 = [{ id: 'plain', name: 'A note' }, { id: 'aim', name: 'What I am after' }, { id: 'question', name: 'A question' }, { id: 'decision', name: 'Decided' }] as const
  type Said28 = { id: string; text: string; by: string; yours: boolean }
  let open28 = $state(''), said28 = $state<(Said28 & { kind: (typeof KINDS28)[number]['id']; where?: string; answers: Said28[] })[]>([{ id: 'a', kind: 'aim', text: 'Like walking out of the sea. Heavy at the hem, nothing at the shoulders.', by: 'You, 3 May', yours: true, answers: [] }, { id: 'b', kind: 'question', text: 'Does it drag when it walks?', by: 'You, 4 May', yours: true, where: 'A pin', answers: [{ id: 'c', text: 'A little. This pin moved up by a hand would clear the floor.', by: 'Assistant, 4 May', yours: false }] }])
  let card29 = $state('pattern')
</script>

{#snippet sheets()}<Shelf label="Example sheets" across={4}>{#each ['dress', 'top', 'skirt'] as n (n)}<Tile name="{n[0].toUpperCase()}{n.slice(1)} 1" image={pic(n + '-small')} on={worn === n} onclick={() => (worn = worn === n ? '' : n)} />{/each}<Tile name="A new one" onclick={none} /></Shelf>{/snippet}
{#snippet chart6()}<div class="crayons">{#each CRAYONS.slice(0, 10) as [name, c] (c)}<Swatch bare {name} color={c} on={color === c} onclick={() => (color = c)} />{/each}</div>{/snippet}

<p>There are {PARTS.length}, and every screen is made only of these. Each one works, whether or not the sketchbook has it yet. A new one is designed here before it is used.</p>
<div class="answers"><h3>How every part answers</h3><dl><div><dt>At rest</dt><dd><Button onclick={none}>Copy</Button></dd></div><div><dt>Chosen</dt><dd><Button pressed onclick={none}>Copy</Button></dd></div><div><dt>Cannot be pressed now</dt><dd><Button disabled onclick={none}>Copy</Button></dd></div></dl>
  <p>Under a mouse it lightens. Under a finger or the pen it goes down, at once. From the keyboard it gets a thick ring in the colour of the pin. What cannot be pressed goes faint but keeps its place, so nothing jumps.</p></div>
{#each Object.entries(GROUPS) as [g, title] (g)}
  <h3>{title}</h3>
  <div class="parts">{#each PARTS.filter((p) => p.group === g) as p (p.id)}<article id={p.id} class={{ all: p.id === 'P20' }}>
    <div class="show">
      {#if p.id === 'P1'}<Bar label="Example tools of the roll" flat>{#each TOOLS as [id, icon] (id)}<Tool {icon} label={id} on={tool === id} onclick={() => (tool = id)} />{/each}</Bar>
      {:else if p.id === 'P2'}<div class="nib"><Bar label="Example tools with a size">{#each TOOLS.slice(0, 3) as [id, icon] (id)}<Tool {icon} label="{id} and its size" on={(tool === 'Scissors' ? 'Pen' : tool) === id} onclick={() => (tool = id)} />{/each}</Bar>{const t = $derived(tool === 'Scissors' ? 'Pen' : tool)}<div class="slip"><Nib {color} size={sizes[t]} crayon={t === 'Crayon'} rubs={t === 'Eraser'} onsize={(v) => (sizes[t] = v)} /></div></div>
      {:else if p.id === 'P3'}<div class="wide slip paints"><Paints colors={CRAYONS} {color} {fetching} onpick={(c) => (color = c)} onfetch={() => (fetching = !fetching)} /></div>
      {:else if p.id === 'P4'}<Bar label="Example take back" flat><Tool icon={Undo} label="Undo" disabled={!done} onclick={() => { done--; undone++ }} /><Tool icon={Redo} label="Redo" disabled={!undone} onclick={() => { undone--; done++ }} /></Bar>
      {:else if p.id === 'P5'}<div class="wide"><Drawers label="Example chest" drawers={CHEST} bind:open={drawer}>{#snippet children(id)}{#if id === 'wardrobe'}{@render sheets()}{:else if id === 'poses'}<Button onclick={none}>Straight</Button><Button onclick={none}>Hand on hip</Button>{:else}<Button onclick={none}>Add a photo of your notebook</Button><Button onclick={none}>Save a picture</Button><Button onclick={none}>Save a 3D model</Button>{/if}{/snippet}</Drawers></div>
      {:else if p.id === 'P6'}<div class="wide"><Card yours title="Tulip dress" bind:rolled><Button onclick={none}>Separate</Button></Card></div><div class="wide"><Card title="Crayon on paper" dot={color} bind:rolled={held}><Nib {color} size={sizes.Crayon} crayon onsize={(v) => (sizes.Crayon = v)} /></Card></div>
      {:else if p.id === 'P7'}<div class="wide slip"><Fold name="What it is made of" holds="Cotton" dot="#e8862a" bind:open={() => fold, (o) => (fold = o)}><p>Its dye, its cloth and its print.</p></Fold><Fold name="Notes" holds="None"><p>Nothing is written.</p></Fold><Fold name="More" holds="Its name"><Button onclick={none}>Go to its drawing</Button></Fold></div>
      {:else if p.id === 'P8'}<Note>Cut into 2. Each part is now its own piece.</Note><Note>This line is open.{#snippet action()}<Button onclick={none}>Rub it out</Button>{/snippet}</Note><Note {busy}>{busy ? 'Sewing' : 'Sewn'}{#snippet action()}<Button onclick={() => (busy = !busy)}>{busy ? 'Stop the example' : 'Again'}</Button>{/snippet}</Note>
      {:else if p.id === 'P9'}<div class="page"><Tag>Dress 1, pattern · moving pins</Tag></div><div class="page"><Tag cloth>Painting on Dress 1</Tag></div>
      {:else if p.id === 'P10'}<div class="tabs"><Segments big label="Example tabs" options={MODES} value={mode} onpick={(m) => (mode = m)} /></div>
      {:else if p.id === 'P11'}<Sheets label="Example piles" piles={[...PILES.slice(0, 2), [{ id: 's', name: 'Skirt 1', image: pic('skirt-small'), kind: 'tracing' }, { id: 'g', name: 'Pattern', kind: 'pattern', ghost: true }], PILES[2]]} here={sheet} onpick={(id) => { if (id !== 'g') sheet = id }} />
      {:else if p.id === 'P26'}<div class="way"><Trail label="Example of where you are" steps={WAY.slice(0, way + 1)} show={5} onpick={(n) => (way = n)} /></div><Button onclick={() => (way = WAY.length - 1)}>To the pieces</Button>
      {:else if p.id === 'P25'}<span class="row"><Next back onclick={none}>Back to Outfit 2</Next><Next onclick={none}>See it worn</Next></span>
      {:else if p.id === 'P12'}<Segments flat label="Example choice" options={[{ id: 'colour', name: 'Dye' }, { id: 'cloth', name: 'Cloth' }, { id: 'print', name: 'Print' }]} value={part} onpick={(x) => (part = x)} />
      {:else if p.id === 'P13'}<span class="row"><Button main onclick={none}>Make 2 pieces</Button><Button onclick={none}>Take off</Button><Button pressed={both} onclick={() => (both = !both)}>Both sides</Button></span>
      {:else if p.id === 'P14'}<div class="cuts">{#each cloths.slice(0, 4) as m (m.id)}<Swatch name={m.name} image={m.src} on={cut === m.name} onclick={() => (cut = m.name)} />{/each}{#each CRAYONS.slice(3, 7) as [name, c] (c)}<Swatch {name} color={c} on={cut === name} onclick={() => (cut = name)} />{/each}{#each TRIMS as m (m.name)}<Swatch name={m.name} image={m.src} on={cut === m.name} onclick={() => (cut = m.name)} />{/each}</div>
      {:else if p.id === 'P15'}{@render chart6()}
      {:else if p.id === 'P16'}<div class="wide slip"><Slider label="Wind" min={0} max={100} value={size} onchange={(v) => (size = v)} /><Slider label="Waist" says="{50 + size / 2} cm" min={0} max={100} value={size} onchange={(v) => (size = v)} /></div>
      {:else if p.id === 'P27'}<div class="wide slip"><Field label="A code for the assistant" value="K7M2Q-9XWT4" fixed /><Field label="Relay key" bind:value={written} secret /></div>
      {:else if p.id === 'P17'}<div class="wide slip"><Pick label="This is" options={[{ id: 'top', name: 'Top' }, { id: 'skirt', name: 'Skirt' }]} value={kind} onpick={(k) => (kind = k)} /></div>
      {:else if p.id === 'P18'}<div class="wide">{@render sheets()}</div>
      {:else if p.id === 'P24'}<div class="shelf"><Rail label="Example shelves" options={[{ id: 'all', name: 'All' }, { id: 'hats', name: 'Hats' }]} value={shelf} onpick={(x) => (shelf = x)} />{#if shelf === 'all'}{@render sheets()}{:else}<p>Draw a hat, or add a photo of one, and it hangs here.</p>{/if}</div>
      {:else if p.id === 'P19'}<div class="wide slip"><Order label="Example order" first="Outermost" last="Next to the skin" items={order} chosen={top} onpick={(id) => (top = id)} onmove={(a, b) => { const o = [...order]; o.splice(b, 0, ...o.splice(a, 1)); order = o }} /></div>
      {:else if p.id === 'P28'}<div class="wide slip"><Notes items={said28} kinds={KINDS28} abouts={[{ id: 'pin', name: 'This pin' }, { id: 'all', name: 'Dress 1' }]} bind:open={open28} onwrite={(text, on) => { said28.push({ id: open28 = `n${said28.length}`, kind: 'plain', text, yours: true, by: 'You, today', where: on === 'pin' ? 'A pin' : undefined, answers: [] }) }} onanswer={(id, text) => said28.find((n) => n.id === id)!.answers.push({ id: `${id}-${text}`, text, yours: true, by: 'You, today' })} onagain={(id, text) => { for (const n of said28) for (const x of [n, ...n.answers]) if (x.id === id) x.text = text }} onkind={(id, k) => (said28.find((n) => n.id === id)!.kind = k)} ontake={(id) => (said28 = said28.filter((n) => n.id !== id))} /></div>
      {:else if p.id === 'P29'}<div class="wide">{#if card29 === 'pattern'}<Index kind="pattern" name="Dress 1, pattern" says="What the cloth is cut by." rows={[{ name: 'made', text: 'You, 3 May, 14:20' }, { name: 'derived from', links: [{ id: 'tracing', name: 'Dress 1, try 2' }] }, { name: 'kind', text: 'dress' }]} foot="Record 4f0c" onpick={(x) => (card29 = x)} />{:else}<Index kind="tracing" name="Dress 1, try 2" says="One try at a garment on its own sheet of tracing paper." rows={[{ name: 'made', text: 'You, 3 May, 14:02' }, { name: 'derived from this', links: [{ id: 'pattern', name: 'Dress 1, pattern' }] }, { name: 'number', text: '2' }]} foot="Record 91ab" onpick={(x) => (card29 = x)} />{/if}</div>
      {:else if p.id === 'P30'}<svg class="seam" viewBox="0 0 300 190" role="img" aria-label="The front and the back of a top, laid flat: the side of the front has three pins, the side of the back is in cross stitches"><path class="cut" d="M20 20H70Q74 62 116 70Q136 118 118 168H20Z" /><path class="cut" d="M280 20H232Q228 62 190 70L188 168H280Z" /><Thread open={[[[20, 20], [20, 168]]]} /><Thread open={[[[280, 20], [280, 168]]]} /><Thread open={[[[190, 70], [188, 168]]]} sewn says={{ at: [218, 120], text: '16.9 cm' }} /><Thread open={[[[116, 70], [123, 90], [127, 112], [126, 136], [118, 168]]]} hand="pin" pins={[{ at: [116, 70], free: true }, { at: [127, 118], free: true, picked: true }, { at: [118, 168], free: true }]} says={{ at: [92, 120], text: '18.2 cm' }} /></svg>
      {:else if p.id === 'P35'}<div class="corners"><Corner left word="Before" label="The page before" onclick={() => {}} /><Corner word="Next" label="The next page" onclick={() => {}} /></div>
      {:else if p.id === 'P34'}<svg class="seam" viewBox="0 0 300 180" role="img" aria-label="Two pieces of a skirt side by side. The edges that face each other are in cross stitches, and both have the number 1"><path class="cut" d="M50 14H110L134 166H26Z" /><path class="cut" d="M196 14H240L270 166H166Z" /><Thread open={[[[110, 14], [134, 166]], [[196, 14], [166, 166]]]} sewn tags={[{ at: [122, 90], n: 1 }, { at: [181, 90], n: 1 }]} /></svg>
      {:else if p.id === 'P33'}<div class="strips"><Strip {color} size={sizes.Crayon} colors={CRAYONS.filter((c) => c[1] === color || [0, 4, 7].includes(CRAYONS.indexOf(c)))} box={CRAYONS} onsize={(v) => (sizes.Crayon = v)} onpick={(c) => (color = c)} onfetch={() => {}} /><Strip rubs {color} size={sizes.Eraser} colors={[]} box={CRAYONS} onsize={(v) => (sizes.Eraser = v)} onpick={() => {}} /></div>
      {:else if p.id === 'P32'}<div class="athand"><svg class="seam" viewBox="0 0 300 170" role="img" aria-label="A thread with three pins. The middle one is held, and a slip with four choices lies above it"><Thread open={[[[20, 150], [90, 126], [150, 118], [210, 126], [280, 150]]]} hand="pin" pins={[{ at: [20, 150], free: true }, { at: [150, 118], free: true, picked: true, alone: lone }, { at: [280, 150], free: true }]} /></svg><AtHand label="At the pin in the example" at={[150, 118]} room={300}><Tool icon={Spline} label="Smooth" word="Smooth" on={!cornered} onclick={() => (cornered = false)} /><Tool icon={ChevronUp} label="Corner" word="Corner" on={cornered} onclick={() => (cornered = true)} /><Tool icon={Unlink} label="Alone" word="Alone" on={lone} onclick={() => (lone = !lone)} /><Tool icon={PinOff} label="Take out" word="Take out" onclick={() => {}} /></AtHand></div>
      {:else if p.id === 'P31'}<svg class="seam" viewBox="0 0 300 200" role="img" aria-label="A skirt with one flame at its hem, running over a seam. A frame lies round it, with a pin at the corner and one above"><clipPath id="p31-cloth"><path d="M100 14H200L250 182H50Z" /></clipPath><path class="cut" d="M100 14H200L250 182H50Z" /><path d="M150 14V182" fill="none" stroke="var(--mark)" stroke-width="1.5" /><g clip-path="url(#p31-cloth)"><path d="M112 190C96 150 124 142 122 104C142 118 144 134 142 148C152 138 154 124 150 112C178 138 186 160 172 190Z" fill="#d9372c" /></g><Thread open={[[[94, 104], [186, 104], [186, 190], [94, 190], [94, 104]], [[140, 104], [140, 76]]]} hand="pin" pins={[{ at: [186, 190], free: true, corner: true }, { at: [140, 76], free: true }]} /></svg>
      {:else if p.id === 'P20'}<PageMarks />
      {:else if p.id === 'P23'}<span class="row"><Next onclick={none}>Trace this skirt</Next><Next disabled>Cut the pattern</Next></span>
      {:else if p.id === 'P22'}<Pad name="Paper" onclick={none} /><Pad name="Tracing paper" tracing on={laying} onclick={() => (laying = !laying)} />
      {:else}<Segments label="The tool in hand" options={[{ id: 'pin', name: 'Pins' }, { id: 'edge', name: 'Edge' }]} value={hand} onpick={(k) => (hand = k as typeof hand)} /><svg class="edge" viewBox={BOX} role="group" aria-label="An edge to change" onpointerdown={(e) => { const p = at(e); e.currentTarget.setPointerCapture(e.pointerId); pin = hand === 'pin' ? edge.right.pins.slice(1, -1).map((q) => ({ id: q.id, d: Math.hypot(toInk(q.p)[0] - Math.abs(p[0] - MID) - MID, toInk(q.p)[1] - p[1]) })).sort((a, b) => a.d - b.d)[0].id : ''; line = [p] }} onpointermove={(e) => { if (!line.length) return; const p = at(e); if (pin) { const [x, y] = fromInk(p), r = pull(edge.right, pin, [Math.abs(x), y]); edge = { ...edge, right: r, left: r } } else line = [...line, p] }} onpointerup={() => { const next = !pin && lay(edge, line.map(fromInk), false); if (next) edge = next; line = []; pin = '' }}>
        <path class="cut" d={'M' + frontOf(edge).map(toInk).map((q) => q.join(' ')).join('L') + 'Z'} /><Thread line={frontOf(edge).map(toInk)} marks={{ lines: said.lines.map((l) => l.map(toInk)), dots: said.dots.map(toInk) }} pins={[...edge.right.pins.slice(1, -1).map((q) => ({ at: toInk(q.p), free: true, corner: q.corner })), ...edge.right.pins.map((q) => ({ at: toInk([-q.p[0], q.p[1]]), free: true, corner: q.corner })).slice(1, -1)]} u={1.6} {hand} />{#if line.length > 2 && !pin}<path class="pencil" d={'M' + line.map((q) => q.join(' ')).join('L')} />{/if}</svg>{/if}
    </div>
    <div class="words"><h3><i>{p.id}</i> {p.name} <em class={p.state}>{STATES[p.state].name}</em></h3><p>{p.text}</p>{#if p.today}<p class="today"><b>Today</b> {p.today}</p>{/if}
      {#if p.rules.length}<p class="why">{p.rules.length > 1 ? 'Rules' : 'Rule'} {#each p.rules as r (r)}<a href="#{r}">{r}</a>{/each}</p>{/if}<Mark id={p.id} {review} /></div>
  </article>{/each}</div>
{/each}

<style>
  h3 { margin: 38px 0 14px; font-size: 21px } p { max-width: 66ch; font-size: 16px; line-height: 1.5; margin: 0 }
  .answers { margin-top: 22px; padding: 4px 0 0 } .answers h3 { margin: 0 0 12px } dl { display: flex; flex-wrap: wrap; gap: 14px 34px; margin: 0 0 14px } dl div { display: grid; gap: 8px; justify-items: start } dt { font-size: 14px; color: var(--soft) } dd { margin: 0 }
  .parts { display: flex; flex-wrap: wrap; gap: 22px } article { flex: 1 1 320px } .all { flex-basis: 100% }
  article { display: grid; grid-template-rows: 1fr auto; border-radius: var(--corner); box-shadow: var(--rest); scroll-margin-top: 80px; overflow: hidden }
  .show { display: grid; gap: 14px; place-content: center; justify-items: center; min-height: 176px; padding: 24px 20px; background: var(--top) } .all .show { place-content: stretch; background: var(--tab) } .words { display: grid; gap: 8px; align-content: start; padding: 16px 18px 18px; border: 1px solid var(--line); border-top: 0; border-radius: 0 0 var(--corner) var(--corner) }
  .show :global(> :is([aria-label='Example choice'], a)), .show > .row, .show > .shelf, .show > .crayons { max-width: 100% }
  article h3 { margin: 0; font-size: 18px; font-weight: 600 } article i { display: inline-block; min-width: 2em; color: var(--soft); font-style: normal; font-weight: 500 } em { margin-left: 6px; padding: 2px 8px; border-radius: var(--corner); background: var(--hover); font: 500 13px/1.5 var(--print); white-space: nowrap } em.new { background: var(--ink); color: var(--card) } em.part { background: var(--tab) }
  .today { padding-left: 12px; border-left: 3px solid var(--line); color: var(--soft) } .today b { color: var(--ink); font-weight: 600 } .why { font-size: 14px; color: var(--soft) } .why a { display: inline-block; padding: 4px 6px; color: inherit }
  .wide { width: min(280px, 72vw) } .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px }
  .corners { position: relative; width: min(300px, 72vw); height: 120px; background: var(--paper); box-shadow: var(--rest) }
  .crayons, .cuts, .shelf, .slip { padding: 10px 12px; border-radius: var(--corner); background: var(--grain), var(--card); box-shadow: var(--lift) } .crayons { display: grid; grid-template-columns: repeat(5, auto) } .cuts { display: grid; grid-template-columns: repeat(4, 66px) } .shelf { display: grid; grid-template-columns: auto minmax(0, 210px); gap: 12px; align-items: start } .shelf p { width: 210px; color: var(--soft) }
  .nib { display: flex; align-items: center; gap: 16px } .nib .slip { width: 224px } .paints { display: grid; gap: 10px } .way { padding: 18px 14px 12px; border-radius: var(--corner); background: var(--top) } .page { width: min(300px, 72vw); height: 58px; display: grid; justify-items: center; align-items: start; background: var(--paper); box-shadow: var(--rest) }
  .tabs { padding-inline: 18px; background: linear-gradient(var(--paper), var(--paper)) top / 100% 14px no-repeat; padding-top: 14px }
  .seam { width: min(300px, 72vw) } .seam > .cut { fill: var(--leaf); filter: drop-shadow(1px 2px 2px var(--shade)) }
  .edge { width: min(300px, 72vw); overflow: visible } .edge { touch-action: none; cursor: crosshair } .edge > .cut { fill: var(--leaf); filter: drop-shadow(1px 2px 2px var(--shade)) } .edge > .pencil { fill: none; stroke: var(--ink); stroke-width: 4 }
  .strips { display: flex; justify-content: center; align-items: start; gap: 28px; padding-left: 200px }
  .athand { position: relative; width: 300px; height: 170px } .athand svg { width: 300px; height: 170px }
</style>
