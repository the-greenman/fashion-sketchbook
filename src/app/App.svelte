<script lang="ts">
  import Camera from '@lucide/svelte/icons/camera'
  import Copy from '@lucide/svelte/icons/copy'
  import Download from '@lucide/svelte/icons/download'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Hand from '@lucide/svelte/icons/hand'
  import NotebookPen from '@lucide/svelte/icons/notebook-pen'
  import Figure from '@lucide/svelte/icons/person-standing'
  import Pen from '@lucide/svelte/icons/pen-line'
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
  import { poseOf } from '../core/pose.ts'
  import { PAGE } from '../core/figure.ts'
  import { KINDS } from '../core/kind.ts'
  import Bar from '../ui/Bar.svelte'
  import Button from '../ui/Button.svelte'
  import Card from '../ui/Card.svelte'
  import Crayon from '../ui/Crayon.svelte'
  import Fold from '../ui/Fold.svelte'
  import Note from '../ui/Note.svelte'
  import Pick from '../ui/Pick.svelte'
  import Segments from '../ui/Segments.svelte'
  import Slider from '../ui/Slider.svelte'
  import Tag from '../ui/Tag.svelte'
  import Tile from '../ui/Tile.svelte'
  import Tool from '../ui/Tool.svelte'
  import ClothPicker from './ClothPicker.svelte'
  import Fitting from './Fitting.svelte'
  import Holding from './Holding.svelte'
  import Parting from './Parting.svelte'
  import Pattern from './Pattern.svelte'
  import PhotoFit from './PhotoFit.svelte'
  import { PhotoImport } from './photo-import.svelte.ts'
  import Wardrobe from './Wardrobe.svelte'
  import { INK_W } from '../stage/ink.ts'
  import { GAITS, Studio, type Gait, type Job, type Mode, type Tool as ToolId } from './studio.svelte.ts'

  let host: HTMLElement, stageEl: HTMLCanvasElement, inkEl: HTMLCanvasElement
  let studio = $state.raw<Studio>(), error = $state('')
  let open = $state<'' | 'wardrobe' | 'pose' | 'export'>(''), photo = $state.raw<PhotoImport>()
  let rect = $state({ x: 0, y: 0, w: 1, h: 1 }), narrow = $state(false), low = $state(false), rolled = $state(false), /** a slip has to lie over the page */ tight = $state(false), /** the slip of the tool in hand is rolled up */ shut = $state(false)
  // the wardrobe and the parting card dock beside the page, or under it when the screen is tall, so the figure is never covered
  const docked = $derived(open === 'wardrobe' || !!studio?.parting || !!studio?.fitting)

  const TOOLS: { id: ToolId; name: string; icon: typeof Crayon | typeof Hand }[] = [{ id: 'pen', name: 'Pen: a thin, solid line', icon: Pen }, { id: 'crayon', name: 'Crayon: broad, grainy colour', icon: Crayon }, { id: 'eraser', name: 'Eraser', icon: Eraser }, { id: 'scissors', name: 'Scissors', icon: Scissors }]
  /** What the pen is for. Picking things up is as different from drawing as drawing is from painting, so it is not one of the tools. */
  const JOBS: { id: 'pick' | Job; name: string; label: string; icon: typeof Hand }[] = [{ id: 'pick', name: 'Pick', label: 'Pick: choose a garment', icon: Hand }, { id: 'draw', name: 'Draw', label: 'Draw: garments, on paper', icon: NotebookPen }, { id: 'paint', name: 'Paint', label: 'Paint: on the cloth', icon: Spool }]
  const job = $derived(studio?.tool === 'hand' ? 'pick' : studio?.job ?? 'draw'), setJob = (j: 'pick' | Job) => { if (j === 'pick') hold('hand'); else { open = ''; void studio!.setJob(j) } }
  /** Take up a tool: the right side turns to what it can do (I29). */
  function hold(t: ToolId) { if (t !== 'hand' || open !== 'wardrobe') open = ''; shut = tight && (t === 'dropper' || (studio!.tool === t && !shut)); studio!.tool = t }
  const MODES: { id: Mode; name: string }[] = [{ id: 'page', name: 'Page' }, { id: 'turn', name: 'Turn' }, { id: 'walk', name: 'Walk' }]
  const STEPS = (Object.keys(GAITS) as Gait[]).map((id) => ({ id, name: GAITS[id] }))

  const DOCK = 392, FOOT = $derived(studio?.fitting ? 262 : studio?.parting && !narrow ? 262 : 440)
  $effect(() => { void docked; if (studio?.croquis) untrack(layout) })
  function layout() {
    const W = host.clientWidth, H = host.clientHeight; narrow = W < 700; low = W < 1000 && H > W
    const pad = narrow ? { t: 74, b: 126, s: 10 } : { t: 16, b: 62, s: 86 }, side = docked && !low ? DOCK : 0, foot = docked && low ? FOOT : 0
    const h = Math.min(H - foot - pad.t - pad.b, ((W - side - 2 * pad.s) * PAGE.h) / PAGE.w), w = (h * PAGE.w) / PAGE.h
    rect = { x: (W - side - w) / 2, y: pad.t + (H - foot - pad.t - pad.b - h) / 2, w, h }; const was = tight; tight = narrow || low || rect.x < 284; if (tight !== was) shut = tight; studio?.layout(W, H, rect)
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
  function down(e: PointerEvent) { if (open !== 'wardrobe') open = ''; if (tight) shut = true; if (studio?.down(touch(e))) { host.querySelector<HTMLElement>('.table')!.setPointerCapture(e.pointerId); e.stopPropagation() } }
  function move(e: PointerEvent) { if (!studio) return; for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) studio.move(touch(c)) }

  async function usePhoto(file?: Blob) {
    if (!file || !studio) return
    try { photo = new PhotoImport(await createImageBitmap(file), studio.joints()) } catch { studio.say('That picture could not be read. A JPEG or PNG works best.') }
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
    const t = { i: 'dropper', p: 'pen', c: 'crayon', e: 'eraser', x: 'scissors', h: 'hand' }[e.key] as ToolId | undefined; if (t && !e.metaKey && !e.ctrlKey) hold(t)
    if (e.key === 'd') setJob(studio.job === 'draw' ? 'paint' : 'draw')
  }
</script>

<svelte:window onkeydown={keys} />
<main bind:this={host} class={{ narrow, low, docked }} style:--dock="{DOCK}px" style:--foot="{FOOT}px">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="table" onpointerdowncapture={down} onpointermove={move} onpointerup={() => studio?.up()} onpointercancel={() => studio?.up()} style:cursor={studio?.tool !== 'hand' ? 'crosshair' : studio.mode === 'page' ? 'pointer' : 'grab'}>
    <div class="leaf page" hidden={studio?.mode === 'walk'} style:left="{rect.x}px" style:top="{rect.y}px" style:width="{rect.w}px" style:height="{rect.h}px"></div>
    <canvas class="stage" bind:this={stageEl} aria-label="The figure"></canvas>
    <canvas class="ink" bind:this={inkEl} aria-label="Your drawing" hidden={studio?.mode !== 'page'} style:left="{rect.x}px" style:top="{rect.y}px" style:width="{rect.w}px" style:height="{rect.h}px"></canvas>
  </div>

  {#if studio}
    {const s = $derived(studio)}
    <div class="tools"><Bar label="Tools" flat={narrow}>
      {#if !narrow}{#each JOBS as j (j.id)}<Tool icon={j.icon} label={j.label} word={j.name} on={job === j.id} onclick={() => setJob(j.id)} />{/each}<hr />{/if}
      {#each TOOLS as t (t.id)}<Tool icon={t.icon} label={t.name} on={s.tool === t.id} disabled={t.id === 'scissors' && s.job !== 'draw'} onclick={() => hold(t.id)} />{/each}
    </Bar>
    <Bar label="Take back" flat><Tool icon={Undo} label="Undo" disabled={!s.undoable} onclick={() => s.undo()} /></Bar></div>

    {#snippet stand()}<Tool icon={Figure} label="Pose" on={open === 'pose'} onclick={() => { s.stopParting(); open = open === 'pose' ? '' : 'pose' }} />{/snippet}
    <div class="left"><Bar label="Sketchbook" flat>
      <Tool icon={Shirt} label="Wardrobe" on={open === 'wardrobe'} onclick={() => { s.stopParting(); open = open === 'wardrobe' ? '' : 'wardrobe' }} />
      <Tool icon={Plus} label="New page" onclick={() => s.newPage()} />
      {#if !narrow}{@render stand()}{/if}
    </Bar></div>
    {#if narrow}<div class="stand"><Bar label="The figure" flat>{@render stand()}</Bar></div>{/if}
    <div class="right"><Bar label="In and out" flat>
      <label class="file" title="Add a photo of your notebook"><Camera size={22} strokeWidth={1.75} /><input type="file" accept="image/*" aria-label="Add a photo of your notebook" onchange={(e) => { void usePhoto(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></label>
      <Tool icon={Download} label="Save a picture or 3D model" on={open === 'export'} onclick={() => (open = open === 'export' ? '' : 'export')} />
    </Bar></div>

    {#if narrow}<div class="jobs"><Segments label="What the pen is for" options={JOBS} value={job} onpick={setJob} /></div>{/if}
    {#if s.fitting}<div class="fitting" style:left="{rect.x}px" style:top="{rect.y}px" style:width="{rect.w}px" style:height="{rect.h}px"><Fitting studio={s} /></div>{/if}
    {#if s.doing}<div class="doing" style:left="{rect.x + rect.w / 2}px" style:top="{rect.y}px"><Tag cloth={job === 'paint'}>{s.doing}</Tag></div>{/if}

    <div class="modes">
      {#if s.mode === 'page' && s.stray && !docked}<div class="open" role="status"><Note>{s.gap?.joins.length ? 'Your line has a gap, where the rings are.' : s.gap?.ends.length ? 'This line does not go round anything yet. Carry on from a ring.' : 'This mark is too small to be cloth.'}{#snippet action()}{#if s.gap?.joins.length}<Button onclick={() => s.joinEnds()}>Close it</Button>{/if}<Button onclick={() => s.rubOut()}>Rub it out</Button>{/snippet}</Note></div>{/if}
      {#if s.sliced && !docked}<div class="open" role="status"><Note>{s.sliced.name} is cut off. Don’t want it? Drag it off the page.{#snippet action()}<Button onclick={() => s.discard()}>Throw it away</Button>{/snippet}</Note></div>{/if}
      {#if s.mode === 'page' && s.angle && !s.parting && !s.fitting}<div class="walk"><Button onclick={() => s.goTo(0)}>Back to the front</Button></div>{/if}
      {#if s.mode === 'walk'}<div class="walk"><Segments label="How it moves" options={STEPS} value={s.gait} onpick={(g) => s.setGait(g)} />
        {#if s.gait === 'stroll' || s.gait === 'walk'}<div class="air"><Slider label="Wind" min={0} max={100} value={s.air * 100} onchange={(v) => s.setAir(v / 100)} /></div>{/if}</div>{/if}
      <Segments big label="Page, turn or walk" options={MODES} value={s.mode} onpick={(m) => s.setMode(m)} />
    </div>

    {const holding = $derived(s.tool !== 'hand' && s.mode !== 'walk')}
    <div class={{ slip: true, tags: (!holding || shut) && (rolled || holding), raised: !!s.angle && s.mode === 'page', noted: s.mode === 'page' && (s.stray || !!s.sliced) }}>
      {#if open === 'pose'}
        <Card title="Pose" onclose={() => (open = '')}>
          <div class="poses">{#each s.poses as p (p.id)}<Tile tall name={p.name} image={p.image} on={p.on} onclick={() => s.setPose(p.pose)} />{/each}</div>
        </Card>
      {:else if open === 'export'}
        <Card title="Save" onclose={() => (open = '')}>
          <Button onclick={() => take('png')}>Picture (PNG)</Button>
          <Button onclick={() => take('glb')}>3D model (GLB)</Button>
          {#if s.mode !== 'page'}<p class="quiet">This device: {s.speed}</p>{/if}
        </Card>
      {:else if !docked}
        {#if holding}<Holding studio={s} scale={rect.w / INK_W} bind:rolled={shut} onfetch={() => hold('dropper')} />{/if}
        {#if s.current && !(narrow && s.sliced)}{const c = $derived(s.current)}
        <Card yours title={c.piece.name} bind:rolled={() => holding || rolled, (v) => { rolled = v; if (!v && holding) hold('hand') }}>
          <ClothPicker studio={s} />
          {#if s.whole}<div class="whole"><img src={s.thumb({ piece: s.whole.id })} alt="" /><span>Cut from {s.whole.name}</span><Button onclick={() => s.putBack()}>Put back together</Button><Button onclick={() => s.discard()}>Throw it away</Button></div>{/if}
          <div class="row"><Button icon={Split} onclick={() => { open = ''; void s.part() }}>Separate</Button><Button onclick={() => { open = ''; void s.fit() }}>Fit to figure</Button></div>
          <div class="row"><Button icon={Copy} onclick={() => s.pull(c.piece.id)}>Copy</Button><Button onclick={() => s.takeOff()}>Take off</Button></div>
          <Pattern studio={s} />
          <Fold name="More">
            <Pick label="This is" options={KINDS} value={c.piece.kind} onpick={(k) => s.setKind(k)} />
            <div class="row"><Button disabled={s.worn[0] === c} onclick={() => s.relayer(-1)}>Wear under</Button><Button disabled={s.worn.at(-1) === c} onclick={() => s.relayer(1)}>Wear over</Button></div>
            {#if s.mode === 'page' && !s.flat.includes(c)}<Button onclick={() => s.toDrawing()}>Go to its drawing</Button>
            {:else if s.mode === 'page' && !s.patternOf(c).panels}<Button pressed={s.seams} onclick={() => { s.seams = !s.seams; if (s.seams) s.tool = 'hand' }}>Change seams</Button>
              {#if s.seams}<p>Stitches are sewn. Solid red is open, for the body to pass through. Tap a line to switch it.</p>{/if}{/if}
          </Fold>
        </Card>{/if}
      {/if}
    </div>

    {#if docked}<div class="dock">{#if s.fitting}<Card title="Fit to figure" onclose={() => s.stopParting()}>
        <p class="quiet">This is your drawing as you made it. Drag the dots until the blue figure wears it: shoulders at its shoulders, elbows in its sleeves. The big dots move and stretch the whole figure.</p>
        <Segments label="Do the arms carry cloth?" options={[{ id: 'yes', name: 'Sleeves' }, { id: 'no', name: 'No sleeves' }]} value={s.sleeves ? 'yes' : 'no'} onpick={(v) => (s.fitting = { ...s.fitting!, sleeves: v === 'yes' })} />
        <Button main onclick={() => s.finishFit()}>Fit it</Button></Card>{:else if s.parting}<Parting studio={s} />{:else}<Wardrobe studio={s} flat={low} onclose={() => (open = '')} />{/if}</div>{/if}
    <div class="says" role="status">{#if s.busy || s.says}<Note busy={!!s.busy}>{s.busy || s.says}</Note>{/if}</div>
    {#if photo}<PhotoFit {photo} body={s.still} onclose={() => (photo = undefined)} ondone={() => { const pose = poseOf(photo!.joints, 1), parts = photo!.lift(s.joints(pose)); photo = undefined; s.addPhoto(parts, pose) }} />{/if}
  {:else}<div class="says" role="status"><Note busy={!error}>{error || 'Opening the sketchbook'}</Note></div>{/if}
</main>

<style>
  main { position: relative; height: 100%; overflow: hidden; background: var(--top); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
  .table { position: absolute; inset: 0; touch-action: none }
  .stage { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none }
  .ink, .page { position: absolute; pointer-events: none }
  .tools { position: absolute; left: 12px; top: 84px; bottom: 12px; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 8px; pointer-events: none } .tools > :global(*) { pointer-events: auto }
  .jobs :global(button) { padding: 0 4px; min-width: var(--touch) } .jobs { position: absolute; top: 12px; left: 50%; transform: translateX(-50%) } hr { width: 70%; margin: 3px 0; border: 0; border-top: 1.5px dashed var(--thread) }
  .doing { position: absolute; transform: translate(-50%, -55%); width: max-content; max-width: calc(100% - 24px); pointer-events: none }
  .fitting { position: absolute; z-index: 1 } .stand { position: absolute; left: 12px; top: 74px } .left { position: absolute; left: 12px; top: 12px } .right { position: absolute; right: 12px; top: 12px }
  .dock { position: absolute; right: 12px; top: 12px; bottom: 12px; width: calc(var(--dock) - 12px); display: grid; align-items: start; z-index: 2 } .low .dock { left: 12px; top: auto; width: auto; max-height: calc(var(--foot) - 12px); height: calc(var(--foot) - 12px) }
  .docked:not(.low) .right { right: calc(var(--dock) + 12px) } .docked:not(.low) .modes, .docked:not(.low) .says { left: calc((100% - var(--dock)) / 2) }
  .low.docked .modes { bottom: calc(var(--foot) + 18px) } .low.docked .tools { bottom: calc(var(--foot) + 12px) } .low.docked.narrow .modes { bottom: calc(var(--foot) + 82px) } .low.docked.narrow .tools { bottom: calc(var(--foot) + 8px) }
  .low.docked .walk { display: none }
  .walk { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px } .air { width: 200px; padding: 3px 14px; border-radius: var(--corner); background: var(--grain), var(--card); color: var(--ink); box-shadow: var(--lift) }
  .whole { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 8px 10px; color: var(--soft) } .whole img { width: 52px; height: 52px; border-radius: 2px; box-shadow: var(--rest); background: var(--paper) } .whole :global(button) { grid-column: 1 / -1; color: var(--ink) }
  .open { position: absolute; bottom: calc(100% + 8px); left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 24px) }
  .modes { position: absolute; bottom: 18px; left: 50%; transform: translateX(-50%); display: grid; justify-items: center; gap: 8px }
  .slip { position: absolute; right: 12px; top: 78px; width: 264px; max-height: calc(100% - 90px); display: flex; flex-direction: column; gap: 8px; pointer-events: none } .slip > :global(*) { pointer-events: auto; min-height: 54px } .slip > :global(.rolled) { flex: none; align-self: end }
  .low:not(.docked) .slip { top: auto; bottom: 18px }
  .narrow .tools { top: auto; bottom: 10px; left: 0; right: 0; flex-direction: row; gap: 6px }
  .narrow .modes { bottom: 82px } .narrow .walk { position: absolute; bottom: calc(100% + 8px); width: 100vw }
  @media (min-width: 1000px) { main:not(.docked) .walk > :global(*) { position: absolute; left: calc(100% + 10px); bottom: 3px } main:not(.docked) .walk > .air { left: auto; right: calc(100% + 10px) } } /* beside, so it never covers the feet */
  .low.narrow:not(.docked) .slip, .narrow .slip { right: 10px; left: 10px; width: auto; top: auto; bottom: 134px; max-height: 45% } .narrow .tags { flex-direction: row-reverse } .narrow.low:not(.docked) :is(.raised, .noted) { bottom: 206px } .narrow .noted.tags { display: none } /* the drawing must stay in view: the tool in hand brings its slip back */
  .file { width: var(--touch); height: var(--touch); display: grid; place-items: center; border-radius: var(--round); cursor: pointer; position: relative } .file:hover { background: color-mix(in srgb, currentColor, transparent 88%) }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0 } .file:focus-within { outline: 3px solid var(--pin) }
  .poses { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 4px 2px } .narrow .poses { grid-template-columns: repeat(5, 1fr); gap: 8px }
  .quiet { margin: 0; font-size: var(--text-small); color: var(--soft) }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px }
  .says { position: absolute; z-index: 1; top: 14px; left: 50%; transform: translateX(-50%); width: max-content; max-width: min(440px, calc(100% - 250px)); pointer-events: none }
  .narrow .says { top: 74px; max-width: calc(100% - 24px) }
  .dock { grid-template-rows: minmax(0, 1fr) } .dock :global(> section) { align-self: start } .low .dock :global(> section) { height: 100% }
</style>
