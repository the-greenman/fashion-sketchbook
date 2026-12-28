import { RelayHost, StalePairing, type HostStatus } from '../adapters/relay-host.ts'

/** The relay that passes an assistant's messages to this page. It keeps none of them. */
const RELAY: string = import.meta.env.VITE_RELAY ?? 'https://relay.semanticops.com'
const KEY = 'sketchbook.relay-key', OPEN = 'sketchbook.door'
const kept = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const keep = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* a page that may keep nothing: the door still works until it is closed */ } }
/** What went wrong, for a person. */
const plain = (e: string) => /key_required/.test(e) ? 'The relay does not know this page, or did not take that key.' : /invalid_origin|origin_forbidden/.test(e) ? 'The relay cannot be used from this page. Open the sketchbook at its own address.' : /invalid_credential/.test(e) ? 'This door has grown old. Shut it and open it again.' : 'The relay could not be reached from here.'

/**
 * The door an assistant comes in by. Open, the notebook can be read and changed by an assistant that has its address and a code, for as long as this page is open.
 * What comes through is answered by `answers`: the same door the screen's own changes go through.
 */
export class Door {
  status = $state<HostStatus>('idle'); wrong = $state(''); address = $state(''); code = $state(''); /** the time of day the code stops working */ until = $state(''); private next = 0; key = $state(kept(KEY)); /** how many messages have been answered */ calls = $state(0)
  private host = new RelayHost({ relayUrl: RELAY, key: () => this.key.trim() || undefined, onHandled: () => this.calls++,
    onChange: (s) => { const was = this.status; this.status = s.status; this.wrong = s.status === 'error' ? plain(s.error ?? '') : ''; if (s.status === 'online' && was !== 'online') void this.pair() } })
  constructor(private answers: () => { handle(text: string): string | undefined }) { if (kept(OPEN)) void this.open() }

  get isOpen() { return this.status !== 'idle' && this.status !== 'error' }
  /** In two or three words, for the front of the drawer. */
  get front() { return this.status === 'online' ? 'Door open' : this.status === 'idle' || this.status === 'error' ? 'Door shut' : this.status === 'connecting' ? 'Opening' : this.status === 'offline' ? 'Waiting' : 'In another tab' }
  get says() {
    return this.status === 'online' ? 'The door is open. An assistant that has the address and the code can read this notebook and change it, for as long as this page is open. It is told which sheet is in front of you and what you have chosen on it, so you can say “this”.'
      : this.status === 'connecting' ? 'Opening the door.' : this.status === 'offline' ? 'The relay has gone quiet. Trying again.'
      : this.status === 'replaced' || this.status === 'rejected' ? 'This notebook is open to an assistant in another tab.'
      : this.wrong || 'The door is shut. No assistant can reach this notebook.'
  }
  /** another tab holds the door, and this one can take it */
  get elsewhere() { return this.status === 'replaced' || this.status === 'rejected' }
  async open() { keep(KEY, this.key.trim()); keep(OPEN, '1'); this.code = ''; await this.host.attach(this.answers()) }
  async here() { await this.host.takeover() }
  shut() { keep(OPEN, ''); clearTimeout(this.next); this.host.detach(); this.code = ''; this.wrong = '' }
  /** The code for the assistant to sign in with. The relay gives the same one until its ten minutes are up, so there is no asking for another: the next is fetched when this one ends. */
  private async pair() {
    clearTimeout(this.next)
    try { const p = await this.host.pair(); this.code = p.code; this.address = p.connectorUrl; this.until = new Date(p.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); this.next = window.setTimeout(() => this.status === 'online' && void this.pair(), Math.max(5000, p.expiresAt - Date.now() + 1000)) }
    catch (e) { if (!(e instanceof StalePairing)) this.wrong = plain(e instanceof Error ? e.message : '') }
  }
  copy() { void navigator.clipboard?.writeText(this.address) }
}
