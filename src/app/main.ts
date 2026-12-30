import { mount } from 'svelte'
import { newest } from '../adapters/installed.ts'
import '../ui/tokens.css'
import App from './App.svelte'

await newest() // on a Home Screen, a new version comes in here and nowhere else
mount(App, { target: document.body })

// With ?cloth in the address, a line at the foot of the page says what became of the finer cloth (`finer.ts`): for trying it on a tablet, which has no console.
if (new URLSearchParams(location.search).has('cloth')) {
  const line = document.body.appendChild(document.createElement('output')); line.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99;padding:4px 8px;font:14px sans-serif;background:Canvas;color:CanvasText;pointer-events:none'
  setInterval(() => (line.textContent = `Finer cloth: ${document.querySelector<HTMLElement>('canvas[data-cloth]')?.dataset.cloth ?? 'open an outfit and press Walk'}`), 500)
}
