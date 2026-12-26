<script lang="ts">
  import Button from '../ui/Button.svelte'
  import { SOURCES, STATES, type Rule } from './guide.ts'
  import type { Review } from './review.svelte.ts'
  /** Rules with their numbers, each to be agreed or changed. */
  let { rules, review }: { rules: Rule[]; review: Review } = $props()
</script>

{#each rules as r (r.id)}
  {const mark = $derived(review.marks[r.id])}
  <article id={r.id}>
    <div><h3><b>{r.id}</b> {r.title} <i class={r.state}>{STATES[r.state].name}</i></h3>
      <p>{r.text}{#if r.why}{' '}<a href="#from-{r.why}">Where this comes from<span class="hide">: {SOURCES[r.why].name}</span></a>{/if}</p>{#if r.today}<p class="today"><b>Today</b> {r.today}</p>{/if}</div>
    <div class="mark"><Button pressed={mark?.say === 'agree'} onclick={() => review.set(r.id, 'agree')}>Agree</Button><Button pressed={mark?.say === 'change'} onclick={() => review.set(r.id, 'change')}>Change</Button></div>
    {#if mark?.say === 'change'}<textarea id="note-{r.id}" aria-label="What to change in {r.id}" placeholder="What should change?" value={mark.note} oninput={(e) => review.note(r.id, e.currentTarget.value)}></textarea>{/if}
  </article>
{/each}

<style>
  article { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 24px; align-items: start; padding: 16px 0; border-bottom: 1.5px dashed var(--line); scroll-margin-top: 80px }
  h3 { margin: 0; font-size: 19px; line-height: 1.3; font-weight: 600 } b { display: inline-block; min-width: 2.3em; color: var(--soft); font-weight: 500 }
  p { margin: 4px 0 0; max-width: 66ch; font-size: 16px; line-height: 1.5 } a { color: inherit; white-space: nowrap }
  i { margin-left: 6px; padding: 2px 8px; border-radius: var(--corner); background: var(--hover); font: 500 13px/1.5 var(--print); white-space: nowrap } i.new { background: var(--ink); color: var(--card) } i.test, i.part { background: var(--tab) } .today { padding-left: 12px; border-left: 3px solid var(--line); color: var(--soft) } .today b { min-width: 0; color: var(--ink); font-weight: 600 }
  .mark { display: flex; gap: 8px } textarea { grid-column: 1 / -1; width: 100%; min-height: 76px; padding: 10px; border: 1px solid var(--line); border-radius: var(--corner); background: var(--card); color: inherit; font: 500 17px/1.4 var(--hand); resize: vertical }
  .hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
  @media (max-width: 620px) { article { grid-template-columns: minmax(0, 1fr) } }
</style>
