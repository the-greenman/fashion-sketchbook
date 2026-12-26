<script lang="ts">
  import Eraser from '@lucide/svelte/icons/eraser'
  import Pen from '@lucide/svelte/icons/pen-line'
  import Scissors from '@lucide/svelte/icons/scissors'
  import Shirt from '@lucide/svelte/icons/shirt'
  import { rank, type Kind } from '../core/kind.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Drawers from '../ui/Drawers.svelte'
  import Order from '../ui/Order.svelte'
  import Path from '../ui/Path.svelte'
  import Segments from '../ui/Segments.svelte'
  import Slider from '../ui/Slider.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tile from '../ui/Tile.svelte'
  import Tool from '../ui/Tool.svelte'
  import { CRAYONS } from './crayons.ts'
  import garments from './guide-garments.json'
  import { LEVELS } from './guide.ts'
  /** A picture of the four levels that can be walked through, with three sample garments. Nothing here draws. */
  let { cloths }: { cloths: { id: string; name: string; src: string }[] } = $props()
  const TOOLS = [['Pen', Pen], ['Crayon', Crayon], ['Eraser', Eraser], ['Scissors', Scissors]] as const, HALVES = ['Upper part', 'Lower part'] as const, src = (id: string) => `${import.meta.env.BASE_URL}guide/${id}.webp`
  let level = $state<(typeof LEVELS)[number]['id']>('outfit'), tool = $state('Pen'), size = $state(35), worn = $state(['dress']), chosen = $state('dress'), half = $state(1), made = $state<Record<string, string>>({}), as = $state<'drawing' | 'pattern'>('drawing'), own = $state<Record<string, boolean>>({}), drawer = $state<'wardrobe' | ''>('wardrobe'), rolled = $state(false)
  const here = $derived(LEVELS.find((l) => l.id === level)!), draws = $derived(level === 'garment' || level === 'print'), g = $derived(garments.find((x) => x.id === chosen)!), key = $derived(chosen + half), mid = (b: number[]) => (b[1] * 1.3 + b[3]) / 2.3
  const zoom = $derived.by(() => { if (level === 'outfit') return ''; const [x0, y0, x1, y1] = g.box, k = Math.min(2, 660 / (x1 - x0), 960 / (y1 - y0)); return `scale(${k}) translate(${360 / k - (x0 + x1) / 2}px, ${540 / k - (y0 + y1) / 2}px)` })
  /** the garment laid out as pattern paper */
  const flat = $derived.by(() => { const [x0, y0, x1, y1] = g.box; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, h: y1 - y0, k: Math.min(268 / (x1 - x0), 800 / (y1 - y0)) } })
  /** the example's outfits, and those the garment is also part of */
  const OUTFITS = [['skirt', 'top'], ['skirt'], ['top'], ['dress']], same = (a: string[], b: string[]) => a.toSorted().join() === b.toSorted().join()
  const others = $derived(level === 'garment' && !own[chosen] ? OUTFITS.filter((o) => o.includes(chosen) && !same(o, worn)) : [])
  function wear(id: string) { worn = worn.includes(id) ? worn.filter((x) => x !== id) : [...worn, id].toSorted((a, b) => rank(a as Kind) - rank(b as Kind)); if (worn.length && !worn.includes(chosen)) chosen = worn.at(-1)! }
  function into(id: string) { chosen = id; level = 'garment' }
  const named = $derived({ outfit: 'Outfit 1', garment: g.name, part: HALVES[half], print: 'Tulips' }), way = $derived(LEVELS.slice(0, LEVELS.findIndex((l) => l.id === level) + 1).map((l) => ({ id: l.id, name: named[l.id] })))
  /** the outermost is first in the list and last on the page */
  const layers = $derived(worn.toReversed().map((id) => ({ id, name: garments.find((x) => x.id === id)!.name, image: src(id + '-small') })))
  function move(a: number, b: number) { const o = worn.toReversed(); o.splice(b, 0, ...o.splice(a, 1)); worn = o.toReversed() }
</script>

<div class="levels">
  <Path steps={way} onpick={(l) => (level = l)} />
  <p><b>{here.name}.</b> {here.text}</p>
  <div class={{ bench: true, draws }}>
    {#if draws}<Bar label="Example tools for drawing">{#each TOOLS as [id, icon] (id)}{#if level !== 'print' || id !== 'Scissors'}<Tool {icon} label={id} on={tool === id} onclick={() => (tool = id)} />{/if}{/each}</Bar>{/if}
    <div class="stack {level}">
    {#each others as o, i (o.join())}<button type="button" class="leaf under" style:--n={i + 1} aria-label="See it in another outfit: {o.map((x) => garments.find((y) => y.id === x)!.name).join(' and ')}" onclick={() => (worn = o)}><span>{#each ['figure', ...o] as x (x)}<img src={src(x)} alt="" />{/each}</span></button>{/each}
    <svg class="leaf" viewBox={level === 'print' ? '0 0 300 300' : '0 0 720 1080'} role="img" aria-label="The page at this level">
      {#if level === 'print'}{const n = $derived(40 + size * 1.6)}<defs><pattern id="rep" width={n} height={n} patternUnits="userSpaceOnUse"><g transform="scale({n / 100})"><path d="M22 58 Q20 18 34 38 Q46 8 54 38 Q68 18 66 58 Q44 78 22 58Z" fill={CRAYONS[3][1]} /><path d="M44 68 V94 M44 86 Q60 84 66 72" fill="none" stroke={CRAYONS[7][1]} stroke-width="6" stroke-linecap="round" /></g></pattern></defs><rect width="300" height="300" fill="url(#rep)" /><rect class="one" width={n} height={n} />
      {:else if level === 'garment' && as === 'pattern'}{#each ['Front', 'Back'] as n, i (n)}<g transform="translate({190 + i * 340} 500) scale({flat.k}) translate({-flat.x} {-flat.y})"><path class="allow" d={g.d} /><path class="piece" d={g.d} /><path class="grain" d="M360 {flat.y - flat.h * 0.14} v{flat.h * 0.36} m-9 -14 l9 14 l9 -14" /></g><text x={190 + i * 340} y={500 + (flat.h * flat.k) / 2 + 74}>{n}</text>{/each}
      {:else}<g class="view" style:transform={zoom}><image href={src('figure')} width="720" height="1080" />
        {#each worn as id (id)}{const w = $derived(garments.find((x) => x.id === id)!)}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <g class={{ far: level !== 'outfit' && id !== chosen }} onclick={() => into(id)}><image href={src(id)} width="720" height="1080" />
            {#each HALVES as h, i (h)}{#if made[id + i]}<clipPath id="c{id}{i}"><rect x="0" width="720" y={i ? mid(w.box) : 0} height={i ? 1080 : mid(w.box)} /></clipPath><pattern id="p{id}{i}" width="96" height="60" patternUnits="userSpaceOnUse"><image href={made[id + i]} width="96" height="60" /></pattern><path class="dye" d={w.d} fill="url(#p{id}{i})" clip-path="url(#c{id}{i})" />{/if}{/each}</g>{/each}
        {#if level === 'garment'}<path class="around" d={g.d} />{/if}
        {#if level === 'part'}<clipPath id="half"><rect x="0" width="720" y={half ? mid(g.box) : 0} height={half ? 1080 : mid(g.box)} /></clipPath><clipPath id="rest"><rect x="0" width="720" y={half ? 0 : mid(g.box)} height={half ? mid(g.box) : 1080} /></clipPath><path class="veil" d={g.d} clip-path="url(#rest)" /><path class="around" d={g.d} clip-path="url(#half)" />{/if}</g>{/if}
    </svg></div>
    <div class="side">
      {#if level === 'outfit'}<Drawers label="Example chest at the outfit" drawers={[{ id: 'wardrobe', name: 'Wardrobe', icon: Shirt, holds: '3 garments' }]} bind:open={drawer}>{#snippet children()}<div class="three gap">{#each garments as x (x.id)}<Tile name={x.name} image={src(x.id + '-small')} on={worn.includes(x.id)} onclick={() => wear(x.id)} />{/each}</div>{/snippet}</Drawers>{#if worn.length}<Card title="Outfit 1" bind:rolled><Order label="What goes over what" first="Outermost" last="Next to the skin" items={layers} {chosen} onpick={(id) => (chosen = id)} onmove={move} /><Button main onclick={() => into(chosen)}>Go into {g.name}</Button></Card>{/if}
      {:else if level === 'garment'}<Card yours title={g.name} bind:rolled><Segments flat label="See it as" options={[{ id: 'drawing', name: 'Drawing' }, { id: 'pattern', name: 'Pattern' }]} value={as} onpick={(x) => (as = x)} /><p>{own[chosen] ? 'A copy, only in this outfit.' : others.length ? `In ${others.length + 1} outfits. A change here changes it in all of them.` : 'Only in this outfit.'}</p>{#if others.length}<Button onclick={() => (own[chosen] = true)}>Make a copy</Button>{/if}<p>Go into a part</p>{#each HALVES as h, i (h)}<Button onclick={() => { half = i; level = 'part' }}>{h}</Button>{/each}</Card>
      {:else if level === 'part'}<Card title="{HALVES[half]} of {g.name}" bind:rolled><div class="three">{#each cloths as m (m.id)}<Swatch name={m.name} image={m.src} on={(made[key] ?? cloths[0].src) === m.src} onclick={() => (made[key] = m.src)} />{/each}</div><Button onclick={() => (level = 'print')}>Draw a print for it</Button></Card>
      {:else}<Card yours title="Tulips" bind:rolled><Slider label="Size" min={0} max={100} value={size} onchange={(v) => (size = v)} /></Card>{/if}
    </div>
  </div>
</div>

<style>
  .levels { display: grid; gap: 14px; justify-items: start; margin: 18px 0 6px } p { margin: 0; max-width: 66ch; font-size: 16px; line-height: 1.5; min-height: 3em }
  .bench { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) 264px; gap: 26px; align-items: center; justify-items: center; padding: 26px; border-radius: var(--round); background: var(--top) } .draws { grid-template-columns: auto minmax(0, 1fr) 264px }
  .stack { position: relative; width: 100%; max-width: 320px } .stack.print { max-width: 400px } .stack > svg { display: block; position: relative; width: 100%; overflow: hidden }
  .under { position: absolute; inset: 0; border: 0; padding: 0; cursor: pointer; z-index: calc(-1 * var(--n)); transform: translateX(calc(var(--n) * 56px)) rotate(calc(var(--n) * .7deg)); transition: transform .2s } .under:hover { transform: translateX(calc(var(--n) * 72px)) rotate(calc(var(--n) * .7deg)) }
  .under span { position: absolute; right: 3px; top: 8px; width: 50px; height: 84px } .under img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover } .garment { isolation: isolate; margin-right: 56px }
  .view { transition: transform .25s } .view g { cursor: pointer } .far { opacity: .22 }
  .around, .one { fill: none; stroke: var(--pin); stroke-width: 4; stroke-dasharray: 13 10; pointer-events: none } .one { stroke-width: 1.5; stroke-dasharray: 5 4 }
  .allow { fill: var(--leaf); stroke: var(--leaf); stroke-width: 34; stroke-linejoin: round; filter: drop-shadow(1px 2px 2px var(--shade)) } .piece { fill: none; stroke: var(--guide); stroke-width: 4 } .grain { fill: none; stroke: var(--guide); stroke-width: 3 } text { font: 500 34px var(--hand); text-anchor: middle; fill: #1c2547 }
  .veil { fill: var(--paper); opacity: .72; pointer-events: none } .dye { mix-blend-mode: multiply }
  .side { width: 100%; min-height: 330px; display: grid; gap: 12px; align-content: center } .side p { min-height: 0 } .gap { gap: 10px } .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) }
  @media (max-width: 760px) { .bench { grid-template-columns: minmax(0, 1fr); padding: 18px } .draws { grid-template-columns: auto minmax(0, 1fr) } .side { grid-column: 1 / -1 } }
</style>
