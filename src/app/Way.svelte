<script lang="ts">
  import Next from '../ui/Next.svelte'
  import Sheets from '../ui/Sheets.svelte'
  import Tag from '../ui/Tag.svelte'
  /** A small table to try the ways about on: where you are, the way on, the way back, and the piles with what could come next. A mock-up: nothing here is drawn or sewn. */
  type G = 'top' | 'skirt'
  type At = { place: 'sketch' | 'pick' | 'trace' | 'pattern' | 'figure'; g?: G }
  const pic = (n: string) => `${import.meta.env.BASE_URL}guide/${n}.webp`, NAME = { top: 'Top 1', skirt: 'Skirt 1' }
  let at = $state.raw<At>({ place: 'sketch' }), trail = $state.raw<At[]>([]), found = $state<G>(), traced = $state.raw<G[]>([]), cut = $state.raw<G[]>([]), said = $state('You are at the sketch of an outfit. The woven label is the one way on.')
  const name = (a: At) => (a.place === 'figure' ? 'Worn' : a.place === 'pattern' ? `${NAME[a.g!]}, pattern` : a.place === 'trace' ? NAME[a.g!] : a.place === 'pick' ? 'tracing paper' : 'Outfit 1')
  const line = $derived(['Outfit 1', ...(at.place === 'pick' ? ['tracing paper'] : at.place === 'figure' ? ['Worn'] : at.g ? [NAME[at.g], ...(at.place === 'pattern' ? ['Pattern'] : [])] : [])].join(' › '))
  /** Go somewhere, and remember where you were. Tracing paper that was only laid down is not a step to come back to. */
  function go(to: At, how: string) { if (at.place !== 'pick') trail = [...trail, at]; at = to; found = undefined; said = how }
  function back() { const to = trail.at(-1)!; trail = trail.slice(0, -1); at = to; found = undefined; said = `Back took you to ${name(to)}. Nothing was changed.` }
  const next = $derived.by(() => {
    const g = at.g!
    if (at.place === 'sketch') return { says: 'Trace a garment', go: () => go({ place: 'pick' }, 'Tracing paper lies over the sketch. Tap the garment you want.') }
    if (at.place === 'pick') return found && { says: `Trace this ${found}`, go: () => { const f = found!; if (!traced.includes(f)) traced = [...traced, f]; go({ place: 'trace', g: f }, `${NAME[f]} has a sheet of its own. Its pattern is an empty outline in the piles: that could come next.`) } }
    if (at.place === 'trace') return { says: cut.includes(g) ? 'To its pattern' : 'Cut the pattern', go: () => { if (!cut.includes(g)) cut = [...cut, g]; go({ place: 'pattern', g }, 'You are on the cutting mat. The table changed under your hands.') } }
    if (at.place === 'pattern') return { says: 'See it worn', go: () => go({ place: 'figure' }, 'The end of the line. Tap a garment the figure wears to go to its pattern.') }
  })
  const piles = $derived([
    [{ id: 'o', name: 'Outfit 1', image: pic('outfit-small'), kind: 'paper' as const }],
    ...(traced.length ? traced.map((g) => [{ id: 't' + g, name: NAME[g], image: pic(g + '-small'), kind: 'tracing' as const }, { id: 'c' + g, name: 'Pattern', image: pic(g + '-small'), kind: 'pattern' as const, ghost: !cut.includes(g) }]) : [[{ id: 'tnone', name: 'A tracing', kind: 'tracing' as const, ghost: true }]]),
    [{ id: 'f', name: 'Worn', image: pic('figure'), kind: 'figure' as const, ghost: !cut.length }],
  ])
  const here = $derived(at.place === 'figure' ? 'f' : at.place === 'pattern' ? 'c' + at.g : at.place === 'trace' ? 't' + at.g : 'o')
  /** A tap in the piles. An empty outline is taken if it is the next step, and says what comes first if it is not. */
  function pull(id: string) {
    if (id === here) return; const g = id.slice(1) as G
    if (id === 'o') return go({ place: 'sketch' }, 'A tap in the piles took you straight to the sketch.')
    if (id === 'tnone') return at.place === 'sketch' ? next!.go() : (said = 'Tap the garment you want, and its tracing is made.')
    if (id[0] === 't') return go({ place: 'trace', g }, `A tap in the piles took you straight to ${NAME[g]}.`)
    if (id[0] === 'c') return cut.includes(g) ? go({ place: 'pattern', g }, `A tap in the piles took you straight to the pattern of ${NAME[g]}.`) : at.place === 'trace' && at.g === g ? next!.go() : (said = `No pattern is cut for ${NAME[g]}. Go to its tracing first, and cut it there.`)
    cut.length ? go({ place: 'figure' }, 'A tap in the piles took you straight to the figure.') : (said = 'Nothing can be worn until a pattern is cut.')
  }
</script>

<div class="table" data-top={at.place === 'pattern' || at.place === 'figure' ? 'mat' : 'wood'}>
  <div class={['leaf', at.place]}>
    <div class="head"><Tag>{line}</Tag></div>
    {#if at.place === 'figure'}
      <img src={pic('figure')} alt="" />
      <div class="spots">{#each cut as g (g)}<button type="button" class={g} onclick={() => go({ place: 'pattern', g }, `A tap on the figure took you to the pattern of ${NAME[g]}.`)}>{NAME[g]}</button>{/each}</div>
    {:else if at.place === 'sketch' || at.place === 'pick'}
      <img src={pic('outfit-small')} alt="" />
      {#if at.place === 'pick'}<div class="spots">{#each ['top', 'skirt'] as const as g (g)}<button type="button" class={g} aria-pressed={found === g} onclick={() => { found = g; said = `The ${g} is chosen. The way on lies on it.` }}>{g}</button>{/each}</div>{/if}
    {:else}
      <img src={pic(at.g + '-small')} alt="" />
    {/if}
    <div class="foot">
      <span>{#if trail.length}<Next back onclick={back}>Back to {name(trail.at(-1)!)}</Next>{/if}</span>
      <span>{#if next}<Next onclick={next.go}>{next.says}</Next>{:else if at.place === 'pick'}<Next disabled>Trace a garment</Next>{/if}</span>
    </div>
  </div>
  <div class="piles"><Sheets label="Sheets of the example" {piles} {here} onpick={pull} /></div>
</div>
<p role="status">{said}</p>
<p class="came">{#if trail.length}You came by: {[...trail, at].map(name).join(' → ')}{:else}You have not moved, so there is nowhere to go back to.{/if}</p>

<style>
  .table { display: grid; justify-items: center; gap: 46px; padding: 0 16px 16px; border-radius: var(--corner); background: var(--top); transition: background .3s }
  .leaf { position: relative; width: min(280px, 100%); aspect-ratio: 2 / 3; display: grid; place-items: center; background: var(--paper); box-shadow: var(--lift) } .trace { background: color-mix(in srgb, var(--paper), var(--guide) 7%) } .pattern { background: var(--leaf) } .figure { background: none; box-shadow: none }
  .leaf img { width: 100%; height: 100%; object-fit: contain } .pick img { opacity: .55 }
  .head { position: absolute; inset: 0 0 auto; display: grid; justify-items: center }
  .foot { position: absolute; inset: auto -14px -24px; display: flex; justify-content: space-between; align-items: center; gap: 8px } .foot :global(button) { min-height: 40px; font-size: .95rem }
  .spots button { position: absolute; left: 30%; width: 40%; border: 2px dashed var(--seam); border-radius: var(--corner); background: color-mix(in srgb, var(--glow), transparent 55%); color: var(--ink); font: 600 14px var(--print); cursor: pointer } .spots .top { top: 22%; height: 17% } .spots .skirt { top: 40%; height: 26% } .spots [aria-pressed='true'] { background: var(--glow) }
  .piles { justify-self: start }
  p { margin: 12px 0 0 } .came { margin-top: 4px; font-size: 15px; color: var(--soft) }
</style>
