<script lang="ts">
  import Hand from '@lucide/svelte/icons/hand'
  import Pencil from '@lucide/svelte/icons/pencil'
  import Scissors from '@lucide/svelte/icons/scissors'
  import { starterMaterials } from '../core/book.ts'
  import { sheet, weave } from '../stage/ink.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Pick from '../ui/Pick.svelte'
  import Rail from '../ui/Rail.svelte'
  import Segments from '../ui/Segments.svelte'
  import Slider from '../ui/Slider.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tile from '../ui/Tile.svelte'
  import Tool from '../ui/Tool.svelte'
  /** The real components with the real tokens. A change of look starts here. */
  const TOKENS = [['--mat', 'The table'], ['--paper', 'Paper, day and night'], ['--card', 'Slips and bars'], ['--ink', 'Words and the tool in hand'], ['--soft', 'Quieter words'], ['--line', 'Hairlines'], ['--guide', 'The figure’s pencil line'], ['--pin', 'The one accent: chosen, main, live']]
  let tool = $state('pen'), mode = $state('page'), size = $state(24), cut = $state('cotton'), on = $state(false), shelf = $state('all'), worn = $state('Satin skirt'), kind = $state('skirt')
  const cloths = starterMaterials().map((m) => { const c = sheet(undefined, 96, 60); weave(c.getContext('2d')!, m, 96, 60, 20); return { ...m, src: c.toDataURL() } })
</script>

<main>
  <h1>Style guide</h1>
  <p>A blue cutting mat, white paper, pencil lines and one red pin. The drawing is the most colourful thing on screen; the tools stay out of its way.</p>
  <h2>Colours</h2>
  <ul>{#each TOKENS as [t, use] (t)}<li><span style:background="var({t})"></span><b>{t}</b>{use}</li>{/each}</ul>
  <h2>Components</h2>
  <div class="grid">
    <figure><Bar label="Example tools" flat>{#each [['pen', Pencil], ['cut', Scissors], ['hand', Hand]] as const as [id, icon] (id)}<Tool {icon} label={id} on={tool === id} onclick={() => (tool = id)} />{/each}</Bar><figcaption>Bar and Tool. One tool is in hand at a time.</figcaption></figure>
    <figure><Segments big label="Example modes" options={[{ id: 'page', name: 'Page' }, { id: 'turn', name: 'Turn' }, { id: 'walk', name: 'Walk' }]} value={mode} onpick={(m) => (mode = m)} /><figcaption>Segments. Exactly one of a few; big for the main choice.</figcaption></figure>
    <figure><span class="row"><Button main onclick={() => {}}>Lift onto a page</Button><Button onclick={() => {}}>Cancel</Button><Button pressed={on} onclick={() => (on = !on)}>Both sides</Button></span><figcaption>Button. One main button on a screen at most.</figcaption></figure>
    <figure class="card"><Card title="Card" onclose={() => {}}><div class="cloths">{#each cloths as m (m.id)}<Swatch name={m.name} image={m.src} on={cut === m.id} onclick={() => (cut = m.id)} />{/each}</div><Slider label="Size" min={2} max={90} value={size} onchange={(v) => (size = v)} /></Card><figcaption>Card, Swatch and Slider. Depth unfolds here, never in the bars.</figcaption></figure>
    <figure class="card"><Card title="Shelves" onclose={() => {}}><div class="shelf"><Rail label="Example shelves" options={[{ id: 'all', name: 'All' }, { id: 'tops', name: 'Tops' }, { id: 'skirts', name: 'Skirts' }]} value={shelf} onpick={(x) => (shelf = x)} /><Tile name="Satin skirt" image={cloths[5].src} on={worn === 'Satin skirt'} onclick={() => (worn = worn ? '' : 'Satin skirt')} /></div><Pick label="This is" options={[{ id: 'top', name: 'Top' }, { id: 'skirt', name: 'Skirt' }]} value={kind} onpick={(k) => (kind = k)} /></Card><figcaption>Rail, Tile and Pick. Choose a shelf, tap a drawing to wear it; Pick is for lists too long for buttons.</figcaption></figure>
  </div>
  <h2>Rules</h2>
  <p>Anything you press is 44 pixels or larger. Labels are plain words for what happens. Colour is never the only sign. The paper stays white at night, so colours are true. Motion stops when the device asks for less of it.</p>
</main>

<style>
  main { max-width: 900px; min-height: 100%; margin: 0 auto; padding: 32px 20px 64px; color: var(--on-mat) }
  h1 { margin: 0; font-size: 40px; line-height: 1.1 } h2 { margin: 36px 0 12px; font-size: 22px } p { max-width: 62ch; font-size: 17px }
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none } li { font-size: 14px } li b { display: block }
  li span { display: block; height: 56px; margin-bottom: 6px; border-radius: var(--round); border: 1px solid var(--mat-line) }
  .grid { display: flex; flex-wrap: wrap; gap: 28px; align-items: start } figure { margin: 0; display: grid; gap: 10px; justify-items: start; color: var(--ink) } figcaption { color: var(--on-mat); font-size: 14px } .card { width: 264px } .card :global(section) { width: 100% }
  .shelf { display: grid; grid-template-columns: auto 1fr; gap: 10px }
  .row { display: flex; flex-wrap: wrap; gap: 8px } .cloths { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) }
</style>
