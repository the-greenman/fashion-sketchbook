<script lang="ts">
  import Next from '../ui/Next.svelte'
  import Sheets from '../ui/Sheets.svelte'
  import Shelf from '../ui/Shelf.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tile from '../ui/Tile.svelte'
  import Trail from '../ui/Trail.svelte'
  /** A small table to try the ways about on: the notebook of outfits, an outfit dressed from the wardrobe, the way on, the way back, the line that says where you are, and the piles with what could come next. A mock-up: nothing here is drawn or sewn. */
  type G = 'top' | 'skirt'
  type At = { place: 'book' } | { place: 'figure'; o: number } | { place: 'sketch' | 'pick' } | { place: 'trace' | 'pattern'; g: G }
  const pic = (n: string) => `${import.meta.env.BASE_URL}guide/${n}.webp`, NAME = { top: 'Top 1', skirt: 'Skirt 1' }
  let at = $state.raw<At>({ place: 'book' }), trail = $state.raw<At[]>([]), found = $state<G>(), traced = $state.raw<G[]>([]), cut = $state.raw<G[]>([]), outfits = $state.raw([1]), worn = $state.raw<Record<number, G[]>>({ 1: [], 2: [] })
  let said = $state('The notebook, open at its outfits. Tap one to open it.')
  const name = (a: At) => (a.place === 'book' ? 'Notebook' : a.place === 'figure' ? `Outfit ${a.o}` : a.place === 'pattern' ? `${NAME[a.g]}, pattern` : a.place === 'trace' ? NAME[a.g] : a.place === 'pick' ? 'Outfit 1, sketch · tracing paper' : 'Outfit 1, sketch')
  /** the outfit whose sheets lie on the table. Only Outfit 1 has a sketch in this mock-up. */
  const open = $derived(at.place === 'book' ? 0 : at.place === 'figure' ? at.o : 1)
  /** Go somewhere, and remember where you were. Tracing paper that was only laid down is not a step to come back to. */
  function go(to: At, how: string) { if (at.place !== 'pick') trail = [...trail, at]; at = to; found = undefined; said = how }
  /** Back to the sheet you had before. */
  function back() { const to = trail.at(-1)!; trail = trail.slice(0, -1); at = to; found = undefined; said = `Back took you to ${name(to)}. Nothing was changed.` }
  /** Where you are, from the notebook in. */
  const line = $derived.by((): [string, At][] => { const book: [string, At] = ['Notebook', { place: 'book' }], fig = (o: number): [string, At] => [`Outfit ${o}`, { place: 'figure', o }], sketch: [string, At] = ['Sketch', { place: 'sketch' }]; if (at.place === 'book') return [book]; if (at.place === 'figure') return [book, fig(at.o)]; if (at.place !== 'trace' && at.place !== 'pattern') return [book, fig(1), sketch]; const g = at.g; return [book, fig(1), sketch, [NAME[g], { place: 'trace', g }], ...(at.place === 'pattern' ? [['Pattern', at] as [string, At]] : [])] })
  const wear = (o: number, g: G, on: boolean) => (worn = { ...worn, [o]: on ? [...worn[o].filter((w) => w !== g), g] : worn[o].filter((w) => w !== g) })
  const next = $derived.by(() => {
    if (at.place === 'figure') return at.o === 1 && !cut.length ? { says: 'To its sketch', go: () => go({ place: 'sketch' }, 'The sketch of Outfit 1. The woven label is the one way on.') } : undefined
    if (at.place === 'sketch') return { says: 'Trace a garment', go: () => go({ place: 'pick' }, 'Tracing paper lies over the sketch. Tap the garment you want.') }
    if (at.place === 'pick') return found && { says: `Trace this ${found}`, go: () => { const f = found!; if (!traced.includes(f)) traced = [...traced, f]; go({ place: 'trace', g: f }, `${NAME[f]} has a sheet of its own. Its pattern is an empty outline in the piles: that could come next.`) } }
    if (at.place === 'trace') { const g = at.g; return { says: cut.includes(g) ? 'To its pattern' : 'Cut the pattern', go: () => { if (!cut.includes(g)) cut = [...cut, g]; go({ place: 'pattern', g }, `You are on the cutting mat. ${NAME[g]} is in the wardrobe now, for any outfit.`) } } }
    if (at.place === 'pattern') { const g = at.g; return { says: 'See it worn', go: () => { wear(1, g, true); go({ place: 'figure', o: 1 }, `Outfit 1 wears ${NAME[g]}. The wardrobe beside the figure holds every garment that is cut.`) } } }
  })
  const piles = $derived([
    [{ id: 'book', name: 'Notebook', kind: 'book' as const }],
    ...(open === 1 ? [[{ id: 'o', name: 'Sketch', image: pic('outfit-small'), kind: 'paper' as const }], ...(traced.length ? traced.map((g) => [{ id: 't' + g, name: NAME[g], image: pic(g + '-small'), kind: 'tracing' as const }, { id: 'c' + g, name: 'Pattern', image: pic(g + '-small'), kind: 'pattern' as const, ghost: !cut.includes(g) }]) : [[{ id: 'tnone', name: 'A tracing', kind: 'tracing' as const, ghost: true }]])] : open ? [[{ id: 'onone', name: 'A sketch', kind: 'paper' as const, ghost: true }]] : []),
    ...(open ? [[{ id: 'f', name: `Outfit ${open}`, image: pic('figure'), kind: 'figure' as const }]] : []),
  ])
  const here = $derived(at.place === 'book' ? 'book' : at.place === 'figure' ? 'f' : at.place === 'pattern' ? 'c' + at.g : at.place === 'trace' ? 't' + at.g : 'o')
  /** A tap in the piles. An empty outline is taken if it is the next step, and says what comes first if it is not. */
  function pull(id: string) {
    if (id === here) return; const g = id.slice(1) as G
    if (id === 'book') return go({ place: 'book' }, 'A tap in the piles took you straight to the notebook. It lies first in the piles, wherever you are.')
    if (id === 'f') return go({ place: 'figure', o: open }, `A tap in the piles took you straight to Outfit ${open}.`)
    if (id === 'onone') return (said = 'In this mock-up only Outfit 1 has a sketch. Dress Outfit 2 from the wardrobe.')
    if (id === 'o') return go({ place: 'sketch' }, 'A tap in the piles took you straight to the sketch.')
    if (id === 'tnone') return at.place === 'sketch' ? next!.go() : (said = 'Go to the sketch and tap the garment you want: its tracing is made there.')
    if (id[0] === 't') return go({ place: 'trace', g }, `A tap in the piles took you straight to ${NAME[g]}.`)
    return cut.includes(g) ? go({ place: 'pattern', g }, `A tap in the piles took you straight to the pattern of ${NAME[g]}.`) : at.place === 'trace' && at.g === g ? next!.go() : (said = `No pattern is cut for ${NAME[g]}. Go to its tracing first, and cut it there.`)
  }
</script>

<div class="table" data-top={at.place === 'pattern' || at.place === 'figure' ? 'mat' : 'wood'}>
  <div class="trail"><Trail label="Where you are" steps={line.map((l) => l[0])} onpick={(n) => go(line[n][1], `The line took you out to ${line[n][0]}. Back leads in again.`)} /></div>
  {#if at.place === 'book'}
    <div class="book"><div class="head"><Tag>Notebook</Tag></div>
      <Shelf label="Outfits" across={3}>
        {#each outfits as o (o)}<Tile tall name="Outfit {o}{worn[o].length ? `: ${worn[o].map((g) => NAME[g]).join(', ')}` : ''}" image={pic(o === 1 ? 'outfit-small' : 'figure')} onclick={() => go({ place: 'figure', o }, `Outfit ${o}, on the figure. ${cut.length ? 'The wardrobe beside it holds every garment that is cut.' : 'Nothing is cut yet, so the way on leads to its sketch.'}`)} />{/each}
        {#if outfits.length < 2}<Tile tall name="A new outfit" onclick={() => { outfits = [1, 2]; go({ place: 'figure', o: 2 }, `Outfit 2 is new. ${cut.length ? 'Dress it from the wardrobe: the garments are the same ones Outfit 1 wears.' : 'The wardrobe is empty until a pattern is cut.'}`) }} />{/if}
      </Shelf>
    </div>
  {:else}
    <div class="spread">
      <div class={['leaf', at.place]}>
        <div class="head"><Tag>{name(at)}</Tag></div>
        {#if at.place === 'figure'}{const o = $derived(at.o)}
          <img src={pic('figure')} alt="" />
          <div class="spots worn">{#each worn[o] as g (g)}<button type="button" class={g} aria-label="{NAME[g]}: to its pattern" onclick={() => go({ place: 'pattern', g }, `A tap on the figure took you to the pattern of ${NAME[g]}.`)}><img src={pic(g + '-small')} alt="" /></button>{/each}</div>
        {:else if at.place === 'sketch' || at.place === 'pick'}
          <img src={pic('outfit-small')} alt="" />
          {#if at.place === 'pick'}<div class="spots">{#each ['top', 'skirt'] as const as g (g)}<button type="button" class={g} aria-pressed={found === g} onclick={() => { found = g; said = `The ${g} is chosen. The way on lies on it.` }}>{g}</button>{/each}</div>{/if}
        {:else if at.place === 'trace' || at.place === 'pattern'}
          <img src={pic(at.g + '-small')} alt="" />
        {/if}
        <div class="foot">
          <span>{#if trail.length}<Next back onclick={() => back()}>Back to {name(trail.at(-1)!)}</Next>{/if}</span>
          <span>{#if next}<Next onclick={next.go}>{next.says}</Next>{:else if at.place === 'pick'}<Next disabled>Trace a garment</Next>{/if}</span>
        </div>
      </div>
      {#if at.place === 'figure'}{const o = $derived(at.o)}
        <div class="wardrobe"><h4>Wardrobe</h4>
          {#if cut.length}<Shelf label="Wardrobe" across={2}>{#each cut as g (g)}{const on = $derived(worn[o].includes(g))}<Tile name={NAME[g]} image={pic(g + '-small')} {on} onclick={() => { said = `${NAME[g]} is ${on ? 'taken off' : 'put on'}. You have not moved.`; wear(o, g, !on) }} />{/each}</Shelf>
          {:else}<p>Empty. A garment comes here when its pattern is cut.</p>{/if}
        </div>
      {/if}
    </div>
  {/if}
  <div class="piles"><Sheets label="Sheets of the example" {piles} {here} onpick={pull} /></div>
</div>
<p role="status">{said}</p>

<style>
  .table { display: grid; justify-items: center; gap: 46px; padding: 14px 16px 16px; border-radius: var(--corner); background: var(--top); transition: background .3s }
  .trail { justify-self: start; margin-bottom: -22px }
  .spread { display: flex; flex-wrap: wrap; justify-content: center; align-items: start; gap: 44px 28px; width: 100% }
  .leaf { position: relative; width: min(280px, 100%); aspect-ratio: 2 / 3; display: grid; place-items: center; background: var(--paper); box-shadow: var(--lift) } .trace { background: color-mix(in srgb, var(--paper), var(--guide) 7%) } .pattern { background: var(--leaf) } .figure { background: none; box-shadow: none }
  .leaf > img { width: 100%; height: 100%; object-fit: contain } .pick > img { opacity: .55 }
  .book { position: relative; width: min(420px, 100%); padding: 44px 18px 18px; border-radius: 2px; background: var(--paper); color: var(--ink); box-shadow: var(--lift) }
  .head { position: absolute; inset: 0 0 auto; display: grid; justify-items: center }
  .foot { position: absolute; inset: auto -14px -24px; display: flex; justify-content: space-between; align-items: center; gap: 8px } .foot :global(button) { min-height: 40px; font-size: .95rem }
  .spots button { position: absolute; left: 30%; width: 40%; border: 2px dashed var(--seam); border-radius: var(--corner); background: color-mix(in srgb, var(--glow), transparent 55%); color: var(--ink); font: 600 14px var(--print); cursor: pointer } .spots .top { top: 22%; height: 17% } .spots .skirt { top: 40%; height: 26% } .spots [aria-pressed='true'] { background: var(--glow) }
  .worn button { padding: 0; border: 0; background: none } .worn img { width: 100%; height: 100%; object-fit: contain } .worn .top { left: 27%; width: 46%; top: 17%; height: 22% } .worn .skirt { left: 31%; width: 38%; top: 34%; height: 22% }
  .wardrobe { width: 190px; padding: 10px 12px 14px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--rest) } h4 { margin: 0 0 10px; font: 600 15px var(--print) } .wardrobe p { margin: 0; font-size: 15px; color: var(--soft) }
  .piles { justify-self: start }
  p { margin: 12px 0 0 }
</style>
