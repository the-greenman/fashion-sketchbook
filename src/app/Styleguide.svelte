<script lang="ts">
  import Eraser from '@lucide/svelte/icons/eraser'
  import Hand from '@lucide/svelte/icons/hand'
  import NotebookPen from '@lucide/svelte/icons/notebook-pen'
  import Pen from '@lucide/svelte/icons/pen-line'
  import Scissors from '@lucide/svelte/icons/scissors'
  import Spool from '@lucide/svelte/icons/spool'
  import Undo from '@lucide/svelte/icons/undo-2'
  import { CLOTHS, PLAIN } from '../core/cloth.ts'
  import { cutting } from '../stage/ink.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Pick from '../ui/Pick.svelte'
  import Rail from '../ui/Rail.svelte'
  import Segments from '../ui/Segments.svelte'
  import Slider from '../ui/Slider.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tile from '../ui/Tile.svelte'
  import Tool from '../ui/Tool.svelte'
  import { CRAYONS } from './crayons.ts'
  import { FLOW, HANDS, SOURCES, STATES, STYLE, WHO, type State } from './guide.ts'
  import Levels from './Levels.svelte'
  import Practice from './Practice.svelte'
  import { Review } from './review.svelte.ts'
  import RuleList from './RuleList.svelte'
  /** The style and interaction guide: the real components with the real tokens, and every rule numbered. A change of look or of behaviour starts here. */
  const pic = (n: string) => `${import.meta.env.BASE_URL}guide/${n}.webp`, RULES = [...STYLE, ...HANDS, ...FLOW], IDS = RULES.map((r) => r.id)
  const TOKENS = [['--mat', 'Worktop'], ['--paper', 'Page, day and night'], ['--card', 'Slips and labels'], ['--cloth', 'Tool roll'], ['--tab', 'Tabs'], ['--ink', 'Words, main action'], ['--soft', 'Quieter words'], ['--guide', 'The figure’s pencil line'], ['--pin', 'The pin']]
  const TOPS = [{ id: 'mat', name: 'Cutting mat' }, { id: 'felt', name: 'Wool felt' }, { id: 'wood', name: 'Wooden table' }], JOBS = [['Pick', Hand], ['Draw', NotebookPen], ['Paint', Spool]] as const, TOOLS = [['Pen', Pen], ['Crayon', Crayon], ['Eraser', Eraser], ['Scissors', Scissors]] as const
  const MODES = [{ id: 'page', name: 'Page' }, { id: 'turn', name: 'Turn' }, { id: 'walk', name: 'Walk' }]
  const review = new Review(), marked = $derived(IDS.filter((id) => review.marks[id]).length)
  let tool = $state('Pen'), job = $state('Draw'), part = $state('colour'), mode = $state('page'), size = $state(40), cut = $state('Cotton'), color = $state('#d8352f'), on = $state(true), shelf = $state('all'), worn = $state('Dress 1'), kind = $state('skirt'), left = $state(false), rolled = $state(false), out = $state(''), copied = $state(false), box = $state<HTMLTextAreaElement>()
  $effect(() => { document.documentElement.dataset.top = review.top })
  const cloths = CLOTHS.map((c, i) => ({ ...c, src: cutting({ ...PLAIN, cloth: c.id, colour: ['#ffffff', '#ffd9e4', '#7f9cc9', '#d8d3f0', '#e9c79b', '#bfe6dc'][i] }).toDataURL() }))
  async function finish() { out = review.text(IDS, TOPS.find((t) => t.id === review.top)!.name); try { await navigator.clipboard.writeText(out); copied = true } catch { copied = false; setTimeout(() => box?.select()) } }
</script>

<main>
  <header class="band">
    <div class="intro"><h1>Style and interaction guide</h1>
      <p>The sketchbook is a notebook on a worktop. You draw on paper, take tools from a cloth roll, and pin what you choose. Everything on this page is the real part it describes, so press it.</p>
      <p class="small">It says how the sketchbook should be, and it is still growing. Of {RULES.length} rules, {(Object.keys(STATES) as State[]).map((k) => `${RULES.filter((r) => r.state === k).length} ${STATES[k].count}`).join(', ')}. Where today’s sketchbook differs, the rule says how.</p>
      <Segments label="Worktop" options={TOPS} value={review.top} onpick={(t) => { review.top = t; review.keep() }} />
      <p class="small">Choose the worktop you like best. It goes into your review.</p>
    </div>
    <div class={{ desk: true, left }}>
      <div class="roll"><Bar label="Example tools">{#each JOBS as [id, icon] (id)}<Tool {icon} label={id} word={id} on={job === id} onclick={() => (job = id)} />{/each}<hr />{#each TOOLS as [id, icon] (id)}<Tool {icon} label={id} on={tool === id} onclick={() => (tool = id)} />{/each}</Bar><Bar label="Example take back" flat><Tool icon={Undo} label="Undo" disabled onclick={() => {}} /></Bar></div>
      <div class="book"><div class="leaf"><img src={pic('figure')} alt="A page of the sketchbook: a dress in crayon on a pencil figure" width="720" height="1080" /><img class="over" src={pic('dress')} alt="" /></div><Segments big label="Example modes" options={MODES} value={mode} onpick={(m) => (mode = m)} /></div>
      <div class="slip"><Card yours title="Dress 1" bind:rolled><div class="cloths">{#each cloths as m (m.id)}<Swatch name={m.name} image={m.src} on={cut === m.name} onclick={() => (cut = m.name)} />{/each}</div><Button onclick={() => {}}>Separate</Button></Card>
        <Button pressed={left} onclick={() => (left = !left)}>I draw with my left hand</Button></div>
    </div>
  </header>

  <nav class="sheet" aria-label="In this guide"><a href="#look">Look</a><a href="#parts">Parts</a><a href="#hands">Pen and fingers</a><a href="#flow">Finding your way</a><a href="#from">Research</a></nav>

  <section class="sheet" id="look">
    <h2>Look</h2>
    <RuleList rules={STYLE} {review} />
    <h3>Colours</h3>
    <ul class="tokens">{#each TOKENS as [t, use] (t)}<li><span style:background="var({t})"></span>{use}</li>{/each}</ul>
    <h3>Lettering</h3>
    <div class="type"><p class="hand">Tulip dress, first try</p><p class="small">Yours: Shantell Sans, 20 and 14</p><p class="print">Cut from Tulip dress</p><p class="small">The sketchbook’s: Outfit, 18, 15 and 13</p></div>
  </section>

  <section class="sheet" id="parts">
    <h2>Parts</h2>
    <p>There are ten, and every screen is made only of these. The slip is at the top of this guide, the rest are below. A new one is added here before it is used.</p>
    <div class="parts">
      <figure><Bar label="Example roll" flat>{#each TOOLS as [id, icon] (id)}<Tool {icon} label={id} on={tool === id} onclick={() => (tool = id)} />{/each}</Bar><figcaption><b>Roll and tool</b> Cloth holds tools. The one in hand is lifted out and pinned. At its head, with a word under each: what the pen is for.</figcaption></figure>
      <figure><div class="tabs"><Segments big label="Example tabs" options={MODES} value={mode} onpick={(m) => (mode = m)} /></div><figcaption><b>Tabs</b> The main choice, hanging from the edge of the page.</figcaption></figure>
      <figure><Segments flat label="Example choice" options={[{ id: 'colour', name: 'Colour' }, { id: 'cloth', name: 'Cloth' }, { id: 'print', name: 'Print' }]} value={part} onpick={(x) => (part = x)} /><figcaption><b>Choice</b> Exactly one of a few.</figcaption></figure>
      <figure><span class="row"><Button main onclick={() => {}}>Make 2 pieces</Button><Button onclick={() => {}}>Take off</Button><Button pressed={on} onclick={() => (on = !on)}>Both sides</Button><Button disabled onclick={() => {}}>Not now</Button></span><figcaption><b>Labels</b> The woven one is the main action, one to a screen at most. A label that stays on gets the pin.</figcaption></figure>
      <figure><div class="cloths wide">{#each cloths.slice(0, 4) as m (m.id)}<Swatch name={m.name} image={m.src} on={cut === m.name} onclick={() => (cut = m.name)} />{/each}</div><figcaption><b>Cuttings</b> Cloth, cut with pinking shears.</figcaption></figure>
      <figure><div class="crayons">{#each CRAYONS.slice(0, 6) as [name, c] (c)}<Swatch bare {name} color={c} on={color === c} onclick={() => (color = c)} />{/each}</div><figcaption><b>Colours</b> Scribbled on paper, as a colour chart would be.</figcaption></figure>
      <figure><div class="wide"><Slider label="Size" min={2} max={90} value={size} onchange={(v) => (size = v)} /></div><figcaption><b>Tape measure</b> How big, how strong, how windy.</figcaption></figure>
      <figure><div class="shelf"><Rail label="Example shelves" options={[{ id: 'all', name: 'All' }, { id: 'dresses', name: 'Dresses' }, { id: 'pages', name: 'Pages' }]} value={shelf} onpick={(x) => (shelf = x)} />{#each ['Dress 1', 'Skirt 1'] as n (n)}<Tile name={n} image={pic(n.split(' ')[0].toLowerCase() + '-small')} on={worn === n} onclick={() => (worn = worn === n ? '' : n)} />{/each}</div><figcaption><b>Dividers and sheets</b> A shelf of drawings. Pinned means worn.</figcaption></figure>
      <figure><div class="wide"><Pick label="This is" options={[{ id: 'top', name: 'Top' }, { id: 'skirt', name: 'Skirt' }]} value={kind} onpick={(k) => (kind = k)} /></div><figcaption><b>List</b> For choices too long for buttons. The device’s own.</figcaption></figure>
    </div>
  </section>

  <section class="sheet" id="hands">
    <h2>Pen and fingers</h2>
    <Practice />
    <p class="small">This sheet follows the rules below, new ones included. The sketchbook does not yet. On your iPad, try the last one: rest a finger on the skirt, then draw across it with the pencil.</p>
    <RuleList rules={HANDS} {review} />
    <h3>Who does what</h3>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label="Who does what" tabindex="0"><table><thead><tr><th>To</th><th>Pen</th><th>Finger</th><th>Mouse</th><th>Keys</th></tr></thead><tbody>{#each WHO as w (w.what)}<tr><th scope="row">{w.what}</th><td>{w.pen}</td><td>{w.finger}</td><td>{w.mouse}</td><td>{w.keys}</td></tr>{/each}</tbody></table></div>
  </section>

  <section class="sheet" id="flow">
    <h2>Finding your way</h2>
    <Levels {cloths} />
    <p class="small">A picture of the levels, not a working sketchbook. Put on the top and the skirt instead of the dress, then go into one of them.</p>
    <RuleList rules={FLOW} {review} />
  </section>

  <section class="sheet" id="from">
    <h2>Research</h2>
    <p>What other people learned about simple pen interfaces, and what we took from it.</p>
    {#each Object.entries(SOURCES) as [id, s] (id)}<article id="from-{id}"><h3><a href={s.url} target="_blank" rel="noopener">{s.name}</a></h3><p>{s.found}</p></article>{/each}
    <p>Double-tapping or squeezing an Apple Pencil: we found no sign that a web page is told about either, so nothing relies on them.</p>
  </section>

  <footer>
    <span role="status">{marked} of {IDS.length} rules looked at</span>
    <Button disabled={marked === IDS.length} onclick={() => review.rest(IDS)}>Agree to the rest</Button><Button main onclick={finish}>Copy my review</Button>
    {#if out}<div><p>{copied ? 'Copied. Paste it into the chat.' : 'Copy this and paste it into the chat.'}</p><textarea id="review" bind:this={box} readonly aria-label="Your review" rows="6" value={out}></textarea></div>{/if}
  </footer>
</main>

<style>
  hr { width: 70%; margin: 3px 0; border: 0; border-top: 1.5px dashed var(--thread) }
  :global(html) { scroll-behavior: smooth } :global(body) { background: var(--top) }
  main { display: grid; gap: 28px; max-width: 1180px; margin: 0 auto; padding: 0 20px 20px } main > * { width: 100% }
  .band { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 7fr); gap: 36px; align-items: center; min-height: min(100vh, 760px); padding: 36px 0 }
  .intro { padding: 26px; border-radius: var(--corner); background: var(--grain), var(--card); box-shadow: var(--lift) }
  h1 { margin: 0; font-size: clamp(32px, 4vw, 46px); line-height: 1.05; font-weight: 700; text-wrap: balance } h2 { margin: 0 0 8px; font-size: 30px; line-height: 1.1 } .sheet > h3 { margin: 34px 0 12px; font-size: 21px }
  p { max-width: 66ch; font-size: 17px; line-height: 1.5 } .small { font-size: 15px; color: var(--soft) } .intro .small { margin: 12px 0 }
  .desk { display: grid; grid-template-columns: auto minmax(0, 1fr) 250px; gap: 26px; align-items: center } .desk.left { grid-template-columns: 250px minmax(0, 1fr) auto } .roll { display: grid; justify-items: center; gap: 8px } .left .roll { order: 3 } .left .slip { order: -1 }
  .left .roll :global([role='toolbar']) { --out: -7px 0 }
  .book .leaf { position: relative } .book .over { position: absolute; inset: 0 }
  .book { display: grid; justify-items: center } .book img { display: block; width: 100%; max-width: 380px; height: auto } .slip { display: grid; gap: 16px; align-content: start }
  .sheet { padding: clamp(18px, 3.4vw, 44px); border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift); scroll-margin-top: 70px }
  nav.sheet { position: sticky; top: 0; z-index: 3; display: flex; gap: 6px; padding: 6px 10px; overflow-x: auto } nav a { flex: none; min-height: 44px; display: grid; place-items: center; padding: 0 14px; border-radius: var(--corner); color: inherit; text-decoration: none } nav a:hover { background: var(--hover) }
  .tokens { display: grid; grid-template-columns: repeat(auto-fill, minmax(98px, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; font-size: 14px; line-height: 1.3 } .tokens span { display: block; height: 62px; margin-bottom: 6px; border-radius: var(--corner); border: 1px solid var(--line) }
  .type { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0 32px; grid-auto-flow: dense } .type p { margin: 0 } .hand { font: 500 30px/1.3 var(--hand) } .print { font-size: 30px; line-height: 1.3 } @media (min-width: 620px) { .type { grid-template: auto auto / 1fr 1fr; grid-auto-flow: column } }
  .parts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 38px 32px; margin-top: 26px } figure { margin: 0; display: grid; gap: 12px; align-content: start; justify-items: start } figcaption { max-width: 40ch; line-height: 1.45 } figcaption b { display: block; font-weight: 600 }
  .tabs { padding-top: 14px; border-top: 0; background: linear-gradient(var(--paper), var(--paper)) top / 100% 14px no-repeat; box-shadow: 0 -1px 0 var(--line); padding-inline: 18px }
  .row { display: flex; flex-wrap: wrap; gap: 10px } .cloths { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px } .cloths.wide { grid-template-columns: repeat(4, minmax(0, 1fr)) } .wide { width: 100%; max-width: 340px } .crayons { display: flex; flex-wrap: wrap }
  .shelf { display: grid; grid-template-columns: auto 96px 96px; gap: 12px; align-items: start }
  .scroll { overflow-x: auto } table { width: 100%; min-width: 640px; border-collapse: collapse; line-height: 1.35 } th, td { padding: 10px 12px 10px 0; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top } th { font-weight: 600 }
  article { padding: 14px 0; border-bottom: 1.5px dashed var(--line); scroll-margin-top: 80px } article h3 { margin: 0; font-size: 18px } article a { color: inherit } article p { margin: 4px 0 0; font-size: 16px }
  footer { position: sticky; bottom: 12px; z-index: 3; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 10px 14px; border-radius: var(--round); background: var(--weave), var(--cloth); color: var(--cloth-ink); box-shadow: var(--lift) } footer > span { margin-right: auto; font-weight: 600 }
  footer div { width: 100% } footer p { margin: 0 0 6px; font-size: 15px } textarea { width: 100%; padding: 10px; border: 1px solid var(--line); border-radius: var(--corner); background: var(--card); color: var(--ink); font: 400 16px/1.4 var(--print) }
  @media (max-width: 1000px) { .band { grid-template-columns: minmax(0, 1fr); min-height: 0; padding: 20px 0 } }
  @media (max-width: 620px) { main { padding-inline: 16px } .desk, .desk.left { grid-template-columns: auto minmax(0, 1fr); gap: 18px } .desk.left { grid-template-columns: minmax(0, 1fr) auto } .slip { grid-column: 1 / -1; order: 4 !important } footer > span { width: 100% } }
</style>
