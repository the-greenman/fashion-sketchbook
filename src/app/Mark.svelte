<script lang="ts">
  import Button from '../ui/Button.svelte'
  import type { Review } from './review.svelte.ts'
  /** Agree with one numbered thing, or say what to change in it. */
  let { id, review }: { id: string; review: Review } = $props()
  const mark = $derived(review.marks[id])
</script>

<div class="mark" role="group" aria-label="Your view of {id}"><Button pressed={mark?.say === 'agree'} onclick={() => review.set(id, 'agree')}>Agree</Button><Button pressed={mark?.say === 'change'} onclick={() => review.set(id, 'change')}>Change</Button></div>
{#if mark?.say === 'change'}<textarea id="note-{id}" aria-label="What to change in {id}" placeholder="What should change?" value={mark.note} oninput={(e) => review.note(id, e.currentTarget.value)}></textarea>{/if}

<style>
  .mark { display: flex; gap: 8px } textarea { grid-column: 1 / -1; width: 100%; min-height: 76px; padding: 10px; border: 1px solid var(--line); border-radius: var(--corner); background: var(--card); color: inherit; font: 500 17px/1.4 var(--hand); resize: vertical }
</style>
