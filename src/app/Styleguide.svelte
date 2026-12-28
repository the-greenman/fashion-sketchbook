<script lang="ts">
  import { CLOTHS, PLAIN } from '../core/cloth.ts'
  import { cutting } from '../stage/ink.ts'
  import Scissors from '@lucide/svelte/icons/scissors'
  import Button from '../ui/Button.svelte'
  import { ASSETS, PLACES, FLOW, HANDS, PARTS, SOURCES, STATES, STYLE, WAYS, WHO, type State } from './guide.ts'
  import Parts from './Parts.svelte'
  import Practice from './Practice.svelte'
  import { Review } from './review.svelte.ts'
  import RuleList from './RuleList.svelte'
  import Way from './Way.svelte'
  /** The style and interaction guide: the real components with the real tokens, and every rule numbered. A change of look or of behaviour starts here. */
  /** the rules about getting about, shown with their mock-up */
  const NAV = ['I11', 'I38', 'I39', 'I40', 'I41', 'I42', 'I43', 'I44', 'I45']
  const RULES = [...STYLE, ...HANDS, ...FLOW], IDS = [...RULES, ...PARTS].map((r) => r.id)
  const TOKENS = [['--mat', 'Worktop'], ['--paper', 'Page, day and night'], ['--card', 'Slips and labels'], ['--cloth', 'Tool roll'], ['--tab', 'Tabs'], ['--ink', 'Words, main action'], ['--soft', 'Quieter words'], ['--guide', 'The figure’s pencil line'], ['--pin', 'The pin']]
  const review = new Review(), marked = $derived(IDS.filter((id) => review.marks[id]).length)
  let out = $state(''), copied = $state(false), box = $state<HTMLTextAreaElement>()
  const cloths = CLOTHS.map((c, i) => ({ ...c, src: cutting({ ...PLAIN, cloth: c.id, colour: ['#ffffff', '#ffd9e4', '#7f9cc9', '#d8d3f0', '#e9c79b', '#bfe6dc'][i] }).toDataURL() }))
  async function finish() { out = review.text(IDS); try { await navigator.clipboard.writeText(out); copied = true } catch { copied = false; setTimeout(() => box?.select()) } }
</script>

<main>
  <header class="band">
    <div class="intro"><h1>Style and interaction guide</h1>
      <p>The sketchbook is a notebook on a worktop. You sketch on paper, trace one garment out, cut its pattern, and the figure wears it. The sketchbook itself is the example: its four places are below.</p>
      <p class="small">It says how the sketchbook should be, and it is still growing. Of {RULES.length} rules, {(Object.keys(STATES) as State[]).map((k) => `${RULES.filter((r) => r.state === k).length} ${STATES[k].count}`).join(', ')}. It also shows all {PARTS.length} parts the sketchbook is made of, and {PARTS.filter((p) => p.state === 'new').length} of those are designed here first. Where today’s sketchbook differs, the rule or the part says how.</p>
    </div>
    <table class="places"><caption>Four places on two tables</caption><tbody>{#each PLACES as p (p.id)}<tr><th scope="row">{p.name}</th><td>{p.is}</td></tr>{/each}</tbody></table>
  </header>

  <nav class="sheet" aria-label="In this guide"><a href="#look">Look</a><a href="#parts">Parts</a><a href="#hands">Pen and fingers</a><a href="#way">Finding your way</a><a href="#flow">From a sketch to a garment</a><a href="#assets">Assets</a><a href="#from">Research</a></nav>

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
    <Parts {cloths} {review} />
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

  <section class="sheet" id="way">
    <h2>Finding your way</h2>
    <p>You always know where you are, how to get back, and what could come next. The line at the head of the table says where you are, from the notebook in to the sheet in front of you. The tag at the head of the sheet and the pin in the piles say the same. Back leads to the sheet you had before. Three things move you: the way on, the way back, and a tap on a sheet. Everything else opens where it is and takes you nowhere.</p>
    <p>The notebook is where every way begins: its outfits, side by side. An outfit is the figure dressed from the wardrobe, and its sketch, tracings and patterns are the sheets in the piles.</p>
    <Way />
    <p class="small">A mock-up to try the rules below. The sketchbook has the way on and the piles. The way back, the line that says where you are, the empty outlines, the notebook of outfits and the wardrobe are designed here first.</p>
    <RuleList rules={FLOW.filter((r) => NAV.includes(r.id))} {review} />
    <h3>Every way between the places</h3>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label="Every way between the places" tabindex="0"><table><thead><tr><th>From</th><th>The tag says</th><th>Way on</th><th>Way back, in a notebook just opened</th><th>A tap reaches</th><th>Opens here</th></tr></thead><tbody>{#each WAYS as w (w.from)}<tr><th scope="row">{w.from}</th><td>{w.tag}</td><td>{w.on}</td><td>{w.back}</td><td>{w.jump}</td><td>{w.opens}</td></tr>{/each}</tbody></table></div>
  </section>

  <section class="sheet" id="flow">
    <h2>From a sketch to a garment</h2>
    <p class="small">The sketchbook is laid out by these rules.</p>
    <RuleList rules={FLOW.filter((r) => !NAV.includes(r.id))} {review} />
  </section>

  <section class="sheet" id="assets">
    <h2>Assets</h2>
    <p>Everything the sketchbook shows that is not code. A new picture, texture or typeface is entered here before it is used. What garments, shapes and cloths there are is another list: the library.</p>
    <ul class="assets">{#each ASSETS as a (a.id)}<li>
      <div class={['show', a.id === 'A15' && 'hand']} data-top={a.token === '--fibre' ? 'wood' : undefined}>{#if a.file?.endsWith('.webp')}<img src={import.meta.env.BASE_URL + a.file} alt="" />{:else if a.token === '--pinked'}<span class="pinked"></span>{:else if a.token}<span style:background={a.token === '--top' ? 'var(--top)' : `var(${a.token}), var(${a.token === '--pin-head' ? '--pin' : a.token === '--fibre' ? '--mat' : '--card'})`} class={{ pinhead: a.token === '--pin-head' }}></span>{:else if a.pkg?.startsWith('@font')}Aa{:else if a.pkg}<Scissors size={34} aria-hidden="true" />{:else}3D{/if}</div>
      <div><h3><b>{a.id}</b> {a.name}</h3><p>{a.is}. {a.used}.</p><p class="small">{a.from}. {a.licence}.</p></div></li>{/each}</ul>
  </section>

  <section class="sheet" id="from">
    <h2>Research</h2>
    <p>What other people learned about simple pen interfaces, and what we took from it.</p>
    {#each Object.entries(SOURCES) as [id, s] (id)}<article id="from-{id}"><h3><a href={s.url} target="_blank" rel="noopener">{s.name}</a></h3><p>{s.found}</p></article>{/each}
    <p>Double-tapping or squeezing an Apple Pencil: we found no sign that a web page is told about either, so nothing relies on them.</p>
  </section>

  <footer>
    <span role="status">{marked} of {IDS.length} rules and parts looked at</span>
    <Button disabled={marked === IDS.length} onclick={() => review.rest(IDS)}>Agree to the rest</Button><Button main onclick={finish}>Copy my review</Button>
    {#if out}<div><p>{copied ? 'Copied. Paste it into the chat.' : 'Copy this and paste it into the chat.'}</p><textarea id="review" bind:this={box} readonly aria-label="Your review" rows="6" value={out}></textarea></div>{/if}
  </footer>
</main>

<style>
  :global(html) { scroll-behavior: smooth } :global(body) { background: var(--top) }
  main { display: grid; gap: 28px; max-width: 1180px; margin: 0 auto; padding: 0 20px 20px } main > * { width: 100% }
  .band { display: grid; gap: 20px; padding: 36px 0 0 }
  .intro { max-width: 760px; padding: 26px; border-radius: var(--corner); background: var(--grain), var(--card); box-shadow: var(--lift) }
  h1 { margin: 0; font-size: clamp(32px, 4vw, 46px); line-height: 1.05; font-weight: 700; text-wrap: balance } h2 { margin: 0 0 8px; font-size: 30px; line-height: 1.1 } .sheet > h3 { margin: 34px 0 12px; font-size: 21px }
  p { max-width: 66ch; font-size: 17px; line-height: 1.5 } .small { font-size: 15px; color: var(--soft) } .intro .small { margin: 12px 0 }
  .sheet { padding: clamp(18px, 3.4vw, 44px); border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift); scroll-margin-top: 70px }
  nav.sheet { position: sticky; top: 0; z-index: 3; display: flex; gap: 6px; padding: 6px 10px; overflow-x: auto } nav a { flex: none; min-height: 44px; display: grid; place-items: center; padding: 0 14px; border-radius: var(--corner); color: inherit; text-decoration: none } nav a:hover { background: var(--hover) }
  .tokens { display: grid; grid-template-columns: repeat(auto-fill, minmax(98px, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; font-size: 14px; line-height: 1.3 } .tokens span { display: block; height: 62px; margin-bottom: 6px; border-radius: var(--corner); border: 1px solid var(--line) }
  .type { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0 32px; grid-auto-flow: dense } .type p { margin: 0 } .hand { font: 500 30px/1.3 var(--hand) } .print { font-size: 30px; line-height: 1.3 } @media (min-width: 620px) { .type { grid-template: auto auto / 1fr 1fr; grid-auto-flow: column } }
  .assets { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 18px 28px; margin: 20px 0 0; padding: 0; list-style: none } .assets li { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 14px; align-items: start } .assets h3 { margin: 0; font-size: 17px } .assets b { color: var(--soft); font-weight: 500 } .assets p { margin: 2px 0 0; font-size: 15px; line-height: 1.4 }
  .show { display: grid; place-items: center; width: 84px; height: 96px; overflow: hidden; border: 1px solid var(--line); border-radius: var(--corner); font: 500 34px/1 var(--print) } .show.hand { font-family: var(--hand) } .show img { width: 84px; height: 96px; object-fit: contain; background: var(--paper) } .show .pinked { width: 60px; height: 64px; background: var(--weave), var(--cloth); mask: var(--pinked) } .show span { width: 100%; height: 100% } .show .pinhead { width: 40px; height: 40px; border-radius: 50% }
  .scroll { overflow-x: auto } table { width: 100%; min-width: 640px; border-collapse: collapse; line-height: 1.35 } th, td { padding: 10px 12px 10px 0; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top } th { font-weight: 600 }
  article { padding: 14px 0; border-bottom: 1.5px dashed var(--line); scroll-margin-top: 80px } article h3 { margin: 0; font-size: 18px } article a { color: inherit } article p { margin: 4px 0 0; font-size: 16px }
  footer { position: sticky; bottom: 12px; z-index: 3; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 10px 14px; border-radius: var(--round); background: var(--weave), var(--cloth); color: var(--cloth-ink); box-shadow: var(--lift) } footer > span { margin-right: auto; font-weight: 600 }
  footer div { width: 100% } footer p { margin: 0 0 6px; font-size: 15px } textarea { width: 100%; padding: 10px; border: 1px solid var(--line); border-radius: var(--corner); background: var(--card); color: var(--ink); font: 400 16px/1.4 var(--print) }
  @media (max-width: 1000px) { .band { grid-template-columns: minmax(0, 1fr); min-height: 0; padding: 20px 0 } }
  @media (max-width: 620px) { main { padding-inline: 16px } footer > span { width: 100% } }
  .places { border-collapse: collapse; color: var(--on-mat); width: 100%; min-width: 0; max-width: 760px; table-layout: fixed } .places th { width: 6.5em } .places caption { text-align: left; font-family: var(--hand); font-size: 22px; padding-bottom: 8px } .places :is(th, td) { text-align: left; vertical-align: top; padding: 8px 14px 8px 0; border-top: 1px solid var(--mat-line) } .places th { font-weight: 600 }
</style>
