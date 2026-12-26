type Downloads = { save(f: { filename: string; data: Blob }): Promise<unknown> }
type Host = { claude?: { use(name: string): Promise<Downloads | null> } }

/** Offer a file to the person. Inside a sandboxed page the host has to do it; everywhere else a link will. */
export async function saveFile(filename: string, data: Blob) {
  const host = (globalThis as Host).claude
  if (host) {
    const d = await host.use('downloads'); if (!d) throw new Error('This page is not allowed to save files here.')
    await d.save({ filename, data }); return
  }
  const url = URL.createObjectURL(data)
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
