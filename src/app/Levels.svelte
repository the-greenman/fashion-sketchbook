<script lang="ts">
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen-line'
  import Scissors from '@lucide/svelte/icons/scissors'
  import { pinned, type Edge } from '../core/edge.ts'
  import type { Pt } from '../core/geom.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Order from '../ui/Order.svelte'
  import Note from '../ui/Note.svelte'
  import Pad from '../ui/Pad.svelte'
  import Sheets from '../ui/Sheets.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tool from '../ui/Tool.svelte'
  import { CRAYONS } from './crayons.ts'
  import garments from './guide-garments.json'
  import { PLACES } from './guide.ts'
  import Thread from './Thread.svelte'
  /** The way a garment is made, in small: sketch, trace, try again, cut, refine, wear. The edges are real, the rest is a picture. */
  type Id = 'top' | 'skirt'
  interface Try { id: string; of: Id; n: number; edge: Edge; marks: Pt[][] }
  const U = 500, src = (id: string) => `${import.meta.env.BASE_URL}guide/${id}.webp`, scaled = (l: number[][]) => l.map(([x, y]): Pt => [x / U, y / U]), d = (l: Pt[], shut = 'Z') => 'M' + l.map((p) => `${Math.round(p[0] * U)} ${Math.round(p[1] * U)}`).join('L') + shut
  const TOP = scaled([[326, 207], [360, 278], [395, 207], [436, 220], [484, 405], [462, 432], [433, 352], [427, 460], [360, 479], [293, 460], [287, 352], [264, 432], [236, 405], [284, 220]]), SKIRT = [...garments.find((x) => x.id === 'skirt')!.d.matchAll(/(\d+) (\d+)/g)].map((m) => [+m[1], +m[2]])
  const FIRST: Record<Id, Edge> = { top: pinned(TOP, TOP), skirt: pinned(scaled(SKIRT), scaled([[312, 484], [415, 490], [471, 708], [360, 751], [247, 708]])) }, NAME = { top: 'Top 1', skirt: 'Skirt 1' }, TOOLS = [['Pen', Pen], ['Crayon', Crayon], ['Eraser', Eraser]] as const
  let tries = $state.raw<Try[]>([]), cut = $state.raw<Partial<Record<Id, { from: number; edge: Edge }>>>({}), here = $state('sketch'), laying = $state(false), tool = $state('Pen'), dye = $state<Record<Id, string>>({ top: CRAYONS[8][1], skirt: CRAYONS[7][1] }), offer = $state.raw<Edge>(), order = $state<Id[]>(['top', 'skirt'])
  const t = $derived(tries.find((x) => x.id === here)), made = $derived(here.startsWith('cut-') ? (here.slice(4) as Id) : undefined), worn = $derived(here === 'figure'), place = $derived(PLACES[worn ? 3 : made ? 2 : t ? 1 : 0]), on = $derived(order.filter((g) => cut[g])), of = $derived(t?.of ?? made)
  const thumb = (l: Pt[], fill: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="170 160 380 620"><path d="${d(l)}" fill="${fill}" fill-opacity=".45" stroke="#3b5bb5" stroke-width="8"/></svg>`)
  const piles = $derived([[{ id: 'sketch', name: 'Outfit 1', image: src('outfit-small'), kind: 'paper' as const }], ...(['top', 'skirt'] as const).map((g) => [...tries.filter((x) => x.of === g).map((x) => ({ id: x.id, name: x.n > 1 ? `try ${x.n}` : NAME[g], image: thumb(x.edge.line, dye[g]), kind: 'tracing' as const })), ...(cut[g] ? [{ id: 'cut-' + g, name: 'Pattern', image: thumb(cut[g].edge.line, '#ffffff'), kind: 'pattern' as const }] : [])]).filter((p) => p.length), [{ id: 'figure', name: 'Worn', image: src('figure'), kind: 'figure' as const }]])
  function go(id: string) { here = id; laying = false; offer = undefined }
  function lay(g: Id, from?: Try) { const n = tries.filter((x) => x.of === g).length + 1, id = `${g}-${n}`; tries = [...tries, { id, of: g, n, edge: from?.edge ?? FIRST[g], marks: [] }]; go(id) }
  const change = (id: string, x: Partial<Try>) => (tries = tries.map((y) => (y.id === id ? { ...y, ...x } : y)))
  function over(a: number, b: number) { const o = [...on]; o.splice(b, 0, ...o.splice(a, 1)); order = [...o, ...order.filter((g) => !cut[g])] }
  function sew(x: Try) { cut = { ...cut, [x.of]: { from: x.n, edge: x.edge } }; go('cut-' + x.of) }
</script>

<div class="levels">
  <p aria-live="polite"><b>{place.name}.</b> {place.text}</p>
  <div class="bench" data-top={made || worn ? undefined : 'wood'}>
    {#if worn}<span></span>{:else}<Bar label="Example tools for drawing">{#each TOOLS.slice(0, made ? 1 : 3) as [id, icon] (id)}<Tool {icon} label={id} on={(made ? 'Pen' : tool) === id} onclick={() => (tool = id)} />{/each}{#if made}<Tool icon={Scissors} label="Scissors" disabled onclick={() => {}} />{/if}</Bar>{/if}
    <div class={{ page: true, made }}>
      {#if worn}
        <svg viewBox="130 60 460 1000" role="group" aria-label="The figure, wearing the outfit"><image href={src('figure')} width="720" height="1080" />{#each on.toReversed() as g (g)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><path class="cloth go" role="button" tabindex="0" aria-label="Go to the pattern of {NAME[g]}" d={d(cut[g]!.edge.line)} fill={dye[g]} onclick={() => go('cut-' + g)} onkeydown={(e) => e.key === 'Enter' && go('cut-' + g)} />{/each}</svg>
      {:else if made}
        <svg viewBox={made === 'top' ? '190 170 340 340' : '190 440 340 350'} role="group" aria-label="The pattern of {NAME[made]}"><path class="allow" d={d(cut[made]!.edge.line)} /><Thread w={720} h={1080} bind:edge={() => cut[made!]!.edge, (edge) => (cut = { ...cut, [made!]: { ...cut[made!]!, edge } })} onstretch={(_, next) => { if (next) cut = { ...cut, [made!]: { ...cut[made!]!, edge: next } } }} /></svg>
        <svg class="small" viewBox="130 60 460 1000" role="img" aria-label="The figure, wearing what is cut"><image href={src('figure')} width="720" height="1080" />{#each on.toReversed() as g (g)}<path class="cloth" d={d(cut[g]!.edge.line)} fill={dye[g]} />{/each}</svg>
      {:else}
        <svg viewBox="130 60 460 1000" role="group" aria-label={t ? `Tracing paper over the outfit, with ${NAME[t.of]}` : 'The sketch of a whole outfit'}><image href={src('figure')} width="720" height="1080" />
          <g class={{ below: t }}>{#each ['skirt', 'top'] as const as g (g)}<image href={src(g)} width="720" height="1080" />{#if laying}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><path class="pickable" role="button" tabindex="0" aria-label="Trace {NAME[g]}" d={d(FIRST[g].line)} onclick={() => lay(g)} onkeydown={(e) => e.key === 'Enter' && lay(g)} />{/if}{/each}</g>
          {#if laying || t}<rect class="film" width="720" height="1080" />{/if}
          {#if t}{const last = $derived(tries.find((x) => x.of === t.of && x.n === t.n - 1))}{#if last}<path class="last" d={d(last.edge.line)} />{/if}<path d={d(t.edge.line)} fill={dye[t.of]} opacity=".3" />{#each t.marks as m, i (i)}<path class="mark" d={d(m, '')} />{/each}
            <Thread w={720} h={1080} bind:edge={() => t!.edge, (edge) => change(t!.id, { edge })} onstretch={(line, next) => { change(t!.id, { marks: [...t!.marks, line] }); offer = next }} />{/if}
        </svg>{/if}
      {#if laying}<span class="says"><Note>Tap the garment to trace.</Note></span>{:else if offer && t}<span class="says"><Note>This runs along the edge.{#snippet action()}<Button onclick={() => { change(t!.id, { edge: offer!, marks: t!.marks.slice(0, -1) }); offer = undefined }}>Make it the edge</Button>{/snippet}</Note></span>{/if}
    </div>
    <div class="side">
      {#if t}<Card title={t.n > 1 ? `${NAME[t.of]}, try ${t.n}` : NAME[t.of]}><Button onclick={() => lay(t!.of, t)}>Try again on a new sheet</Button><Button main onclick={() => sew(t!)}>Cut the pattern</Button></Card>
      {:else if made}<Card title="{NAME[made]}, pattern"><p>Cut from {cut[made]!.from > 1 ? `try ${cut[made]!.from}` : 'the first sheet'}.</p><div class="dyes">{#each CRAYONS.slice(3, 11) as [name, c] (c)}<Swatch {name} color={c} on={dye[made] === c} onclick={() => (dye[made!] = c)} />{/each}</div></Card>{/if}
      {#if worn}<Card title="Outfit 1, worn">{#if on.length}<Order label="What goes over what" first="Outermost" last="Next to the skin" items={on.map((g) => ({ id: g, name: NAME[g], image: thumb(cut[g]!.edge.line, dye[g]) }))} onpick={(g) => go('cut-' + g)} onmove={over} />{:else}<p>Nothing is cut yet. Cut a pattern and the figure wears it.</p>{/if}</Card>{/if}
      <Sheets label="Example sheets" {piles} {here} onpick={go} />
      {#if !made && !worn}<Pad name="Tracing paper" tracing on={laying} onclick={() => { const now = !laying; go('sketch'); laying = now }} />{/if}
    </div>
  </div>
  <ol>{#each PLACES as p (p.id)}<li><b>{p.name}</b>{p.is}</li>{/each}</ol>
</div>

<style>
  .levels { display: grid; gap: 14px; margin: 0 0 6px; color: var(--on-mat) } .bench { color: var(--ink) } p { margin: 0; max-width: 66ch; font-size: 16px; line-height: 1.5 } .levels > p { min-height: 4.5em }
  .bench { display: grid; grid-template-columns: auto minmax(0, 1fr) 290px; gap: 26px; align-items: center; justify-items: center; padding: 26px; border-radius: var(--round); background: var(--top) }
  .page { position: relative; width: 100%; max-width: 360px } .page > svg { display: block; width: 100%; background: var(--paper); box-shadow: var(--lift) } .made { max-width: 560px; display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 16px; align-items: end } .made > svg:first-child { background: none; box-shadow: none; overflow: visible }
  image { pointer-events: none } .below { opacity: .55 } .film { fill: var(--paper); opacity: .42; pointer-events: none } .pickable { fill: transparent; cursor: pointer } .pickable:hover, .pickable:focus-visible { fill: var(--guide); fill-opacity: .3; outline: none; stroke: var(--guide); stroke-width: 5 }
  .last { fill: none; stroke: var(--soft); stroke-width: 2; opacity: .5 } .mark { fill: none; stroke: #1c2547; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round } .allow { fill: var(--leaf); stroke: var(--leaf); stroke-width: 26; stroke-linejoin: round; filter: drop-shadow(1px 2px 2px var(--shade)) } .cloth { mix-blend-mode: multiply; opacity: .85 } .go { cursor: pointer } .go:focus-visible { outline: none; stroke: var(--pin); stroke-width: 5 }
  .says { position: absolute; left: 8px; right: 8px; bottom: 10px; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center } .says :global(> *) { max-width: 100%; flex-wrap: wrap } .side { width: 100%; min-height: 400px; display: grid; gap: 18px; align-content: end; justify-items: start } .side :global(> :first-child:not(nav)) { width: 100% } .dyes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) }
  ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px 24px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 16px; line-height: 1.45 } li b { display: block }
  @media (max-width: 860px) { .bench { grid-template-columns: auto minmax(0, 1fr); padding: 18px; gap: 18px } .side { grid-column: 1 / -1; min-height: 0 } }
</style>
