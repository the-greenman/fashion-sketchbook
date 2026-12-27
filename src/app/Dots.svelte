<script lang="ts">
  import { footOf, warper, type Joint, type Joints } from '../core/register.ts'
  import type { Pt } from '../core/geom.ts'
  /** The figure and its joints as dots, to stand under a drawing. Goes inside an svg as high as `h`. */
  let { joints: j, h, body }: { joints: Joints; h: number; body: { outline: Pt[]; joints: Joints } } = $props()
  const LIMBS: [Joint, Joint][] = [['neck', 'shoulder_l'], ['neck', 'shoulder_r'], ['shoulder_l', 'elbow_l'], ['elbow_l', 'wrist_l'], ['shoulder_r', 'elbow_r'], ['elbow_r', 'wrist_r'], ['shoulder_l', 'hip_l'], ['shoulder_r', 'hip_r'], ['hip_l', 'hip_r'], ['hip_l', 'knee_l'], ['knee_l', 'ankle_l'], ['hip_r', 'knee_r'], ['knee_r', 'ankle_r']]
  const foot = $derived(footOf(j, h)), way = (...p: Pt[]) => 'M' + p.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')
  const edge = $derived(way(...body.outline.map(warper(body.joints, j, { arm_l: true, arm_r: true, legs: true }))) + 'Z')
</script>

<g style:--unit="{h / 1100}px">
  <path class="edge under" d={edge} /><path class="edge" d={edge} />
  {#each LIMBS as [a, b] (a + b)}<path d={way(j[a], j[b])} />{/each}
  <path d={way([foot[0], foot[1] - h * 0.045], foot)} />
  {#each Object.entries(j) as [k, p] (k)}<circle class={{ big: k === 'neck' }} cx={p[0]} cy={p[1]} r={k === 'neck' ? h * 0.017 : h * 0.0095} />{/each}
  <circle class="big" cx={foot[0]} cy={foot[1]} r={h * 0.017} />
</g>

<style>
  path { fill: none; stroke: var(--mat); stroke-width: calc(3 * var(--unit)); opacity: .35 }
  .edge { stroke-width: calc(2.5 * var(--unit)); stroke-linejoin: round; opacity: 1 } .under { stroke: var(--paper); stroke-width: calc(7 * var(--unit)); opacity: .8 }
  circle { fill: var(--paper); stroke: var(--mat); stroke-width: calc(4 * var(--unit)) } circle.big { fill: var(--pin); stroke: var(--paper) }
</style>
