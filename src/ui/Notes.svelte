<script lang="ts" generics="K extends string, A extends string">
  import Button from './Button.svelte'
  import Segments from './Segments.svelte'
  /** Words laid on a thing: a paper label for each note with its first line, one of them open, and a line to write the next. It does not know what the things are: it is handed their names. */
  interface Said { id: string; text: string; /** who wrote it, and when */ by: string; /** your own words can be written again */ yours: boolean }
  let { items, kinds, abouts, about = $bindable(), open = $bindable(''), draft = $bindable(''), onwrite, onanswer, onagain, onkind, ontake }: {
    items: (Said & { kind: K; /** which part of the thing it is on, where it is on a part */ where?: string; /** it is on what is chosen now */ on?: boolean; answers: Said[] })[]; /** what a note can be, the plain one first */ kinds: readonly { id: K; name: string }[]; /** what a new note could be laid on, the most exact first */ abouts: readonly { id: A; name: string }[]; about?: A; /** the note that is open */ open?: string; /** what is written and not laid down yet */ draft?: string
    onwrite: (text: string, about: A) => void; onanswer: (id: string, text: string) => void; onagain: (id: string, text: string) => void; onkind: (id: string, kind: K) => void; ontake: (id: string) => void } = $props()
  const id = $props.id(), to = $derived(abouts.find((a) => a.id === about) ?? abouts[0]), here = $derived(items.find((n) => n.id === open))
  /** what the line is for while a note is open: an answer to it, or its words again. Else a new note. */
  let doing = $state<{ what: 'answer' | 'again'; id: string }>(), kept = '', line = $state<HTMLTextAreaElement>()
  const job = $derived(doing && [here, ...(here?.answers ?? [])].some((n) => n?.id === doing!.id) ? doing : undefined)
  function begin(what: 'answer' | 'again', id: string, text = '') { if (!job) kept = draft; doing = { what, id }; draft = text; line?.focus() }
  function stop() { doing = undefined; draft = kept; kept = '' }
  function done() { const t = draft.trim(); if (!t) return; if (!job) { draft = ''; onwrite(t, to.id) } else { const j = job; stop(); if (j.what === 'answer') onanswer(j.id, t); else onagain(j.id, t) } }
  /** a note opened from elsewhere is brought into sight, however long the slip is */
  let list = $state<HTMLUListElement>()
  $effect(() => { if (open && list) list.querySelector('.open')?.scrollIntoView({ block: 'nearest' }) })
  function press(n: string) { if (job) stop(); open = open === n ? '' : n }
</script>

{#snippet said(n: Said)}<p class="text">{n.text}</p><small>{n.by}</small>{/snippet}
<div class="notes">
  {#if items.length}<ul bind:this={list}>{#each items as n (n.id)}<li class={{ open: n.id === open, on: n.on }}>
    <button type="button" class="head" aria-expanded={n.id === open} aria-label={n.id === open ? `Close: ${n.text.split('\n')[0]}` : undefined} onclick={() => press(n.id)}>{#if n.kind !== kinds[0].id || n.where}<small>{[n.kind !== kinds[0].id && kinds.find((k) => k.id === n.kind)?.name, n.where].filter(Boolean).join(' · ')}</small>{/if}<span>{n.text}</span>{#if n.answers.length && n.id !== open}<small>{n.answers.length === 1 ? '1 answer' : `${n.answers.length} answers`}</small>{/if}</button>
    {#if n.id === open}<div class="whole">{@render said(n)}
      {#each n.answers as a (a.id)}<div class="answer">{@render said(a)}{#if a.yours}<Button onclick={() => begin('again', a.id, a.text)}>Write it again</Button>{/if}</div>{/each}
      <Segments flat label="What it is" options={kinds} value={n.kind} onpick={(k) => onkind(n.id, k)} />
      <div class="row"><Button onclick={() => begin('answer', n.id)}>Answer</Button>{#if n.yours}<Button onclick={() => begin('again', n.id, n.text)}>Write it again</Button>{/if}<Button onclick={() => ontake(n.id)}>Take it away</Button></div></div>{/if}
    {#if n.on}<i class="pin"></i>{/if}</li>{/each}</ul>{/if}
  {#if !job && abouts.length > 1}<Segments flat label="A new note about" options={abouts} value={to.id} onpick={(a) => (about = a)} />{/if}
  <label for={id}>{job ? (job.what === 'answer' ? 'Your answer' : 'Written again') : abouts.length > 1 ? 'What you want to say' : `A new note about ${to?.name}`}</label>
  <textarea {id} bind:this={line} bind:value={draft} rows="2"></textarea>
  <div class="row"><Button disabled={!draft.trim()} onclick={done}>{job ? (job.what === 'answer' ? 'Answer it' : 'Keep it so') : 'Lay it on'}</Button>{#if job}<Button onclick={stop}>Leave it</Button>{/if}</div>
</div>

<style>
  .notes { display: grid; gap: 8px; min-width: 0 } ul { display: grid; gap: 7px; margin: 0; padding: 0; list-style: none } small, label { font-size: var(--text-small); color: var(--soft) }
  li { position: relative; min-width: 0; border-radius: var(--corner); background: var(--card); box-shadow: var(--rest) } .on, .open { background: var(--held) } .pin { top: -4px; right: -4px }
  .head { width: 100%; min-height: var(--touch); display: grid; gap: 1px; align-content: center; padding: 6px 12px; border: 0; background: none; color: var(--ink); font: 500 16px/1.3 var(--hand); text-align: left; cursor: pointer } .head span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis } .head small { font-family: var(--print) } .open .head span { display: none } .open .head { color: var(--soft) } .open .head::after { content: 'Close ▴'; font: 400 var(--text-small) var(--print) }
  .whole { display: grid; gap: 8px; padding: 0 12px 12px } .text { margin: 0; font: 500 16px/1.4 var(--hand); color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere } .answer { display: grid; gap: 4px; justify-items: start; padding-left: 12px; border-left: 2px solid var(--edge) }
  .row { display: flex; flex-wrap: wrap; gap: 8px }
  textarea { width: 100%; box-sizing: border-box; min-height: calc(var(--touch) * 1.5); padding: 6px 4px; border: 0; border-bottom: 2px solid var(--edge); border-radius: 0; background: none; color: var(--ink); font: 500 16px/1.4 var(--hand); resize: none; user-select: text; -webkit-user-select: text; field-sizing: content; max-height: 40vh } textarea:focus-visible { outline: none; border-bottom-color: var(--ink) }
</style>
