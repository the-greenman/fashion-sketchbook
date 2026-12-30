type Downloads = { save(f: { filename: string; data: Blob }): Promise<unknown> }
type Host = { claude?: { use(name: string): Promise<Downloads | null> } }
/** `left`: the person closed the sheet without saving. `ask`: the device wants a fresh tap before it opens that sheet, because making the file took too long. */
export type Given = 'saved' | 'left' | 'ask'

/** Offer a file to the person. Inside a sandboxed page the host has to do it, on an iPad's Home Screen the share sheet does, and everywhere else a link will. */
export async function saveFile(filename: string, data: Blob): Promise<Given> {
  const host = (globalThis as Host).claude
  if (host) {
    const d = await host.use('downloads'); if (!d) throw new Error('This page is not allowed to save files here.')
    await d.save({ filename, data }); return 'saved'
  }
  // an app on an iPad's Home Screen has no downloads: a link there does nothing, or opens the file over the app with no way back. Only Apple has `standalone`
  if ((navigator as { standalone?: boolean }).standalone) {
    const files = [new File([data], filename, { type: data.type })]
    if (navigator.canShare?.({ files })) try { await navigator.share({ files }); return 'saved' } catch (e) {
      const why = (e as Error)?.name; if (why === 'AbortError') return 'left'; if (why === 'NotAllowedError') return 'ask'; throw e
    }
  }
  const url = URL.createObjectURL(data)
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000); return 'saved'
}
