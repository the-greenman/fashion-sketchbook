<script lang="ts">
  import Camera from '@lucide/svelte/icons/camera'
  import Copy from '@lucide/svelte/icons/copy'
  import Download from '@lucide/svelte/icons/download'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Hand from '@lucide/svelte/icons/hand'
  import NotebookPen from '@lucide/svelte/icons/notebook-pen'
  import Pen from '@lucide/svelte/icons/pen-line'
  import Pipette from '@lucide/svelte/icons/pipette'
  import Plus from '@lucide/svelte/icons/plus'
  import Scissors from '@lucide/svelte/icons/scissors'
  import Spool from '@lucide/svelte/icons/spool'
  import Shirt from '@lucide/svelte/icons/shirt'
  import Split from '@lucide/svelte/icons/ungroup'
  import Undo from '@lucide/svelte/icons/undo-2'
  import { onMount, untrack } from 'svelte'
  import { fetchBody } from '../adapters/figure-gltf.ts'
  import { saveFile } from '../adapters/save-file.ts'
  import { idbStore } from '../adapters/store-idb.ts'
  import { memoryStore } from '../core/store.ts'
  import { parseBook } from '../core/book.ts'
  import { PAGE } from '../core/figure.ts'
  import { KINDS } from '../core/kind.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Pick from '../ui/Pick.svelte'
  import Segments from '../ui/Segments.svelte'
  import Slider from '../ui/Slider.svelte'
  import Swatch from '../ui/Swatch.svelte'
  import Tool from '../ui/Tool.svelte'
  import ClothPicker from './ClothPicker.svelte'
  import { CRAYONS } from './crayons.ts'
  import Parting from './Parting.svelte'
  import Pattern from './Pattern.svelte'
  import PhotoFit from './PhotoFit.svelte'
  import { PhotoImport } from './photo-import.svelte.ts'
  import Wardrobe from './Wardrobe.svelte'
  import { GAITS, Studio, type Gait, type Job, type Mode, type Tool as ToolId } from './studio.svelte.ts'

  let host: HTMLElement, stageEl: HTMLCanvasElement, inkEl: HTMLCanvasElement
  let studio = $state.raw<Studio>(), error = $state('')
  let open = $state<'' | 'colours' | 'wardrobe' | 'export'>(''), photo = $state.raw<PhotoImport>()
  let rect = $state({ x: 0, y: 0, w: 1, h: 1 }), narrow = $state(false), low = $state(false), rolled = $state(false)
  // the wardrobe and the parting card dock beside the page, or under it when the screen is tall, so the figure is never covered
  const docked = $derived(open === 'wardrobe' || !!studio?.parting)

  const TOOLS: { id: ToolId; name: string; icon: typeof Crayon | typeof Hand }[] = [{ id: 'pen', name: 'Pen: a thin, solid line', icon: Pen }, { id: 'crayon', name: 'Crayon: broad, grainy colour', icon: Crayon }, { id: 'eraser', name: 'Eraser', icon: Eraser }, { id: 'scissors', name: 'Scissors', icon: Scissors }]
  /** What the pen is for. Picking things up is as different from drawing as drawing is from painting, so it is not one of the tools. */
  const JOBS: { id: 'pick' | Job; name: string; label: string; icon: typeof Hand }[] = [{ id: 'pick', name: 'Pick', label: 'Pick: choose and move garments', icon: Hand }, { id: 'draw', name: 'Draw', label: 'Draw: garments, on paper', icon: NotebookPen }, { id: 'paint', name: 'Paint', label: 'Paint: on the cloth', icon: Spool }]
  const job = $derived(studio?.tool === 'hand' ? 'pick' : studio?.job ?? 'draw'), setJob = (j: 'pick' | Job) => { if (j === 'pick') studio!.tool = 'hand'; else void studio!.setJob(j) }
  const MODES: { id: Mode; name: string }[] = [{ id: 'page', name: 'Page' }, { id: 'turn', name: 'Turn' }, { id: 'walk', name: 'Walk' }]
  const STEPS = (Object.keys(GAITS) as Gait[]).map((id) => ({ id, name: GAITS[id] }))

  const DOCK = 392, FOOT = $derived(studio?.parting && !narrow ? 262 : 440)
  $effect(() => { void docked; if (studio?.croquis) untrack(layout) })
  function layout() {
    const W = host.clientWidth, H = host.clientHeight; narrow = W < 700; low = W < 1000 && H > W
    const pad = narrow ? { t: 74, b: 126, s: 10 } : { t: 16, b: 62, s: 86 }, side = docked && !low ? DOCK : 0, foot = docked && low ? FOOT : 0
    const h = Math.min(H - foot - pad.t - pad.b, ((W - side - 2 * pad.s) * PAGE.h) / PAGE.w), w = (h * PAGE.w) / PAGE.h
    rect = { x: (W - side - w) / 2, y: pad.t + (H - foot - pad.t - pad.b - h) / 2, w, h }; studio?.layout(W, H, rect)
  }
  onMount(() => {
    const watch = new ResizeObserver(layout)
    void (async () => {
      const body = await fetchBody(import.meta.env.BASE_URL + 'body.glb')
      const store = await idbStore().catch(memoryStore), first = await store.load().catch(() => undefined)
      const s = new Studio(stageEl, inkEl, body, store); studio = s; layout()
      const sample = first || location.search === '?empty' ? undefined : await fetch(import.meta.env.BASE_URL + 'sample-book.json').then((r) => (r.ok ? r.json() : undefined)).catch(() => undefined) as { book: unknown; ink: Record<string, string> } | undefined
      if (sample) for (const [id, url] of Object.entries(sample.ink)) await store.putInk(id, await (await fetch(import.meta.env.BASE_URL + url)).blob())
      await s.open(first ?? (sample && parseBook(sample.book))); watch.observe(host); Object.assign(window, { studio: s })
    })().catch((e) => (error = `The sketchbook could not open: ${e.message}`))
    return () => watch.disconnect()
  })

  const touch = (e: PointerEvent) => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, pressure: e.pressure, id: e.pointerId, stylus: e.pointerType === 'pen', finger: e.pointerType === 'touch' } }
  function down(e: PointerEvent) { if (open === 'colours' || open === 'export') open = ''; if (studio?.down(touch(e))) { host.querySelector<HTMLElement>('.table')!.setPointerCapture(e.pointerId); e.stopPropagation() } }
  function move(e: PointerEvent) { if (!studio) return; for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) studio.move(touch(c)) }

  async function usePhoto(file?: Blob) {
    if (!file || !studio) return
    try { photo = new PhotoImport(await createImageBitmap(file), studio.joints) } catch { studio.say('That picture could not be read. A JPEG or PNG works best.') }
  }
  async function take(kind: 'png' | 'glb' | 'book') {
    if (!studio) return; open = ''
    const name = (studio.page?.name ?? 'page').toLowerCase().replace(/\W+/g, '-')
    try {
      if (kind === 'png') await saveFile(`${name}.png`, await studio.picture())
      if (kind === 'glb') await saveFile(`${name}.glb`, await studio.model())
    } catch (e) { studio.say(e instanceof Error ? e.message : 'The file was not saved.') }
  }
  function keys(e: KeyboardEvent) {
    if (!studio || photo || (e.target as HTMLElement).matches?.('input')) return
    if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); studio.undo(); return }
    const t = { i: 'dropper', p: 'pen', c: 'crayon', e: 'eraser', x: 'scissors', h: 'hand' }[e.key] as ToolId | undefined; if (t && !e.metaKey && !e.ctrlKey) studio.tool = t
    if (e.key === 'd') void studio.setJob(studio.job === 'draw' ? 'paint' : 'draw')
  }
</script>

<svelte:window onkeydown={keys} />
<main bind:this={host} class={{ narrow, low, docked }} style:--dock="{DOCK}px" style:--foot="{FOOT}px">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="table" onpointerdowncapture={down} onpointermove={move} onpointerup={() => studio?.up()} onpointercancel={() => studio?.up()} style:cursor={studio?.tool === 'hand' ? 'grab' : 'crosshair'}>
    <div class="leaf page" hidden={studio?.mode === 'walk'} style:left="{rect.x}px" style:top="{rect.y}px" style:width="{rect.w}px" style:height="{rect.h}px"></div>
    <canvas class="stage" bind:this={stageEl} aria-label="The figure"></canvas>
    <canvas class="ink" bind:this={inkEl} aria-label="Your drawing" hidden={studio?.mode !== 'page'} style:left="{rect.x}px" style:top="{rect.y}px" style:width="{rect.w}px" style:height="{rect.h}px"></canvas>
  </div>

  {#if studio}
    {const s = $derived(studio)}
    <div class="tools"><Bar label="Tools" flat={narrow}>
      {#if !narrow}{#each JOBS as j (j.id)}<Tool icon={j.icon} label={j.label} word={j.name} on={job === j.id} onclick={() => setJob(j.id)} />{/each}<hr />{/if}
      {#each TOOLS as t (t.id)}<Tool icon={t.icon} label={t.name} on={s.tool === t.id} disabled={t.id === 'scissors' && s.job !== 'draw'} onclick={() => (s.tool = t.id)} />{/each}
    </Bar>
    <div class="paints" role="group" aria-label="Colour"><button class="colour" aria-label="Colour and size" aria-expanded={open === 'colours'} onclick={() => (open = open === 'colours' ? '' : 'colours')}><span style:background={s.color}></span></button><Tool icon={Pipette} label="Eyedropper: pick up a colour and its cloth from the page" on={s.tool === 'dropper'} onclick={() => (s.tool = 'dropper')} /></div>
    <Bar label="Take back" flat><Tool icon={Undo} label="Undo" disabled={!s.undoable} onclick={() => s.undo()} /></Bar></div>

    <div class="left"><Bar label="Sketchbook" flat>
      <Tool icon={Shirt} label="Wardrobe" on={open === 'wardrobe'} onclick={() => { s.stopParting(); open = open === 'wardrobe' ? '' : 'wardrobe' }} />
      <Tool icon={Plus} label="New page" onclick={() => s.newPage()} />
    </Bar></div>
    <div class="right"><Bar label="In and out" flat>
      <label class="file" title="Add a photo of your notebook"><Camera size={22} strokeWidth={1.75} /><input type="file" accept="image/*" aria-label="Add a photo of your notebook" onchange={(e) => { void usePhoto(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></label>
      <Tool icon={Download} label="Save a picture or 3D model" on={open === 'export'} onclick={() => (open = open === 'export' ? '' : 'export')} />
    </Bar></div>

    {#if narrow}<div class="jobs"><Segments label="What the pen is for" options={JOBS} value={job} onpick={setJob} /></div>{/if}
    {#if s.doing}<p class={{ doing: true, cloth: job === 'paint' }} style:left="{rect.x + rect.w / 2}px" style:top="{rect.y}px">{s.doing}</p>{/if}

    <div class="modes">
      {#if s.mode === 'page' && s.stray && !s.parting}<div class="open" role="status"><span>This line is open. Join its ends and it becomes cloth.</span><Button onclick={() => s.rubOut()}>Rub it out</Button></div>{/if}
      {#if s.mode === 'page' && s.angle && !s.parting}<div class="walk"><Button onclick={() => s.goTo(0)}>Back to the front</Button></div>{/if}
      {#if s.mode === 'walk'}<div class="walk"><Segments label="How it moves" options={STEPS} value={s.gait} onpick={(g) => s.setGait(g)} />
        {#if s.gait === 'stroll' || s.gait === 'walk'}<div class="air"><Slider label="Wind" min={0} max={100} value={s.air * 100} onchange={(v) => s.setAir(v / 100)} /></div>{/if}</div>{/if}
      <Segments big label="Page, turn or walk" options={MODES} value={s.mode} onpick={(m) => s.setMode(m)} />
    </div>

    <div class="slip">
      {#if open === 'colours'}
        <Card title="Colour" onclose={() => (open = '')}>
          <div class="crayons">{#each CRAYONS as [name, c] (c)}<Swatch bare {name} color={c} on={s.color === c} onclick={() => { s.color = c; if (s.tool !== 'pen' && s.tool !== 'crayon') s.tool = 'crayon' }} />{/each}</div>
          {#if s.tool !== 'hand' && s.tool !== 'scissors' && s.tool !== 'dropper'}{const t = $derived(s.tool)}<Slider label="Size" min={2} max={90} value={s.sizes[t]} onchange={(v) => (s.sizes[t] = v)} />{/if}
          <Button pressed={s.mirror} disabled={!s.even} onclick={() => (s.mirror = !s.mirror)}>Draw both sides at once</Button>
          {#if s.source}<Button pressed={s.joining} onclick={() => (s.joining = !s.joining)}>Join new cloth to {s.source.piece.name}</Button>{/if}
        </Card>
      {:else if open === 'export'}
        <Card title="Save" onclose={() => (open = '')}>
          <Button onclick={() => take('png')}>Picture (PNG)</Button>
          <Button onclick={() => take('glb')}>3D model (GLB)</Button>
          {#if s.mode !== 'page'}<p class="quiet">This device: {s.speed}</p>{/if}
        </Card>
      {:else if s.current && !docked}
        {const c = $derived(s.current)}
        <Card yours title={c.piece.name} bind:rolled>
          <ClothPicker studio={s} />
          {#if s.whole}<div class="whole"><img src={s.thumb({ piece: s.whole.id })} alt="" /><span>Cut from {s.whole.name}</span><Button onclick={() => s.putBack()}>Put back together</Button></div>{/if}
          <Button icon={Split} onclick={() => { open = ''; void s.part() }}>Separate</Button>
          <div class="row"><Button icon={Copy} onclick={() => s.pull(c.piece.id)}>Copy</Button><Button onclick={() => s.takeOff()}>Take off</Button></div>
          <Pattern studio={s} />
          <details>
            <summary>More</summary>
            <Pick label="This is" options={KINDS} value={c.piece.kind} onpick={(k) => s.setKind(k)} />
            <div class="row"><Button disabled={s.worn[0] === c} onclick={() => s.relayer(-1)}>Wear under</Button><Button disabled={s.worn.at(-1) === c} onclick={() => s.relayer(1)}>Wear over</Button></div>
            {#if s.mode === 'page' && !s.flat.includes(c)}<Button onclick={() => s.toDrawing()}>Go to its drawing</Button>
            {:else if s.mode === 'page' && !s.patternOf(c).panels}<Button pressed={s.seams} onclick={() => { s.seams = !s.seams; if (s.seams) s.tool = 'hand' }}>Change seams</Button>
              {#if s.seams}<p>Stitches are sewn. Solid red is open, for the body to pass through. Tap a line to switch it.</p>{/if}{/if}
          </details>
        </Card>
      {/if}
    </div>

    {#if docked}<div class="dock">{#if s.parting}<Parting studio={s} />{:else}<Wardrobe studio={s} flat={low} onclose={() => (open = '')} />{/if}</div>{/if}
    <p class="says" role="status">{s.busy || s.says}</p>
    {#if photo}<PhotoFit {photo} onclose={() => (photo = undefined)} ondone={() => { const parts = photo!.lift(); photo = undefined; s.addPhoto(parts) }} />{/if}
  {:else}<p class="says" role="status">{error || 'Opening the sketchbook'}</p>{/if}
</main>

<style>
  main { position: relative; height: 100%; overflow: hidden; background: var(--top); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
  .table { position: absolute; inset: 0; touch-action: none }
  .stage { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none }
  .ink, .page { position: absolute; pointer-events: none }
  .tools { position: absolute; left: 12px; top: 84px; bottom: 12px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 8px; pointer-events: none } .tools > :global(*) { pointer-events: auto }
  .paints { display: grid; padding: 6px 9px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  .jobs :global(button) { padding: 0 4px; min-width: var(--touch) } .jobs { position: absolute; top: 12px; left: 50%; transform: translateX(-50%) } hr { width: 70%; margin: 3px 0; border: 0; border-top: 1.5px dashed var(--thread) }
  .doing { position: absolute; transform: translate(-50%, -4px); margin: 0; width: max-content; max-width: calc(100% - 24px); padding: 5px 14px; border-radius: 0 0 var(--corner) var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--rest); font-size: var(--text-small); text-align: center; pointer-events: none } .doing.cloth { background: var(--weave), var(--cloth); color: var(--cloth-ink); outline: 1.5px dashed var(--thread); outline-offset: -4px; padding-block: 7px }
  .left { position: absolute; left: 12px; top: 12px } .right { position: absolute; right: 12px; top: 12px }
  .dock { position: absolute; right: 12px; top: 12px; bottom: 12px; width: calc(var(--dock) - 12px); display: grid; align-items: start; z-index: 2 } .low .dock { left: 12px; top: auto; width: auto; max-height: calc(var(--foot) - 12px); height: calc(var(--foot) - 12px) }
  .docked:not(.low) .right { right: calc(var(--dock) + 12px) } .docked:not(.low) .modes, .docked:not(.low) .says { left: calc((100% - var(--dock)) / 2) }
  .low.docked .modes { bottom: calc(var(--foot) + 18px) } .low.docked .tools { bottom: calc(var(--foot) + 12px) } .low.docked.narrow .modes { bottom: calc(var(--foot) + 82px) } .low.docked.narrow .tools { bottom: calc(var(--foot) + 8px) }
  .low.docked .walk { display: none }
  .walk { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px } .air { width: 200px; padding: 3px 14px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  .whole { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 8px 10px; color: var(--soft) } .whole img { width: 52px; height: 52px; border-radius: 2px; box-shadow: var(--rest); background: var(--paper) } .whole :global(button) { grid-column: 1 / -1; color: var(--ink) }
  .open { position: absolute; bottom: calc(100% + 8px); left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 24px); display: flex; align-items: center; gap: 12px; padding: 6px 6px 6px 14px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  .modes { position: absolute; bottom: 18px; left: 50%; transform: translateX(-50%); display: grid; justify-items: center; gap: 8px }
  .slip { position: absolute; right: 12px; top: 78px; width: 264px; max-height: calc(100% - 170px); display: grid; grid-template-rows: minmax(0, 1fr); align-items: start }
  .narrow .tools { top: auto; bottom: 10px; left: 0; right: 0; flex-direction: row; gap: 6px } .narrow .paints { grid-auto-flow: column; padding: 9px 5px }
  .narrow .modes { bottom: 82px } .narrow .walk { position: absolute; bottom: calc(100% + 8px); width: 100vw }
  @media (min-width: 1000px) { main:not(.docked) .walk > :global(*) { position: absolute; left: calc(100% + 10px); bottom: 3px } main:not(.docked) .walk > .air { left: auto; right: calc(100% + 10px) } } /* beside, so it never covers the feet */
  .narrow .slip { right: 10px; left: 10px; width: auto; top: auto; bottom: 134px; max-height: 45% }
  .colour { width: var(--touch); height: var(--touch); padding: 9px; border: 0; border-radius: var(--round); background: none; cursor: pointer } .colour:hover { background: color-mix(in srgb, currentColor, transparent 88%) }
  .colour span { display: block; height: 100%; border-radius: 50%; border: 2px solid var(--card); outline: 1.5px solid var(--soft) }
  .file { width: var(--touch); height: var(--touch); display: grid; place-items: center; border-radius: var(--round); cursor: pointer; position: relative } .file:hover { background: color-mix(in srgb, currentColor, transparent 88%) }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0 } .file:focus-within { outline: 3px solid var(--pin) }
  .crayons { display: grid; grid-template-columns: repeat(5, 1fr); justify-items: center }
  .quiet { margin: 0; font-size: var(--text-small); color: var(--soft) }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px }
  details :global(> * + *) { margin-top: 8px } details :global(> button) { width: 100% }
  summary { min-height: var(--touch); display: flex; align-items: center; cursor: pointer; color: var(--soft) } summary::after { content: '▾'; margin-left: 6px } details[open] summary::after { content: '▴' }
  details p { margin-bottom: 0; font-size: var(--text-small); color: var(--soft) }
  .says { position: absolute; z-index: 1; top: 14px; left: 50%; transform: translateX(-50%); margin: 0; max-width: min(440px, calc(100% - 250px)); padding: 10px 16px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift); text-align: center; pointer-events: none } .says:empty { display: none }
  .narrow .says { top: 74px; max-width: calc(100% - 24px); width: max-content }
  .dock { grid-template-rows: minmax(0, 1fr) } .dock :global(> section) { align-self: start } .low .dock :global(> section) { height: 100% }
</style>
