import { MARGIN, type Mark, type Page, type Paper, type Stroke } from '../core/paper.ts'

/** Pages as a PDF file. Lines and words only, in letters every reader has, so it needs no package. One millimetre on the page is one millimetre on paper. */
const PT = 72 / 25.4, n = (v: number) => (Math.round(v * 100) / 100 + 0).toString(), at = ([x, y]: readonly [number, number]) => `${n(x * PT)} ${n(y * PT)}`
const PEN: Record<Stroke, string> = { cut: '0 G 1.1 w [] 0 d', sew: '0 G 0.5 w [5 3] 0 d', thin: '0.35 G 0.5 w [] 0 d', pale: '0.7 G 0.4 w [] 0 d' }
/** what lies between 128 and 160 in the letters of a PDF, by the place it has elsewhere */
const MORE = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'
const byte = (c: string) => { const k = c.codePointAt(0)!, i = MORE.indexOf(c); return (k >= 32 && k < 127) || (k > 160 && k < 256) ? k : i >= 0 && k ? 128 + i : 63 }
const words = (t: string) => `<${[...t.normalize('NFC')].map((c) => byte(c).toString(16).padStart(2, '0')).join('')}>`
const mark = (m: Mark) => ('line' in m ? `${PEN[m.as]} ${m.line.map((p, i) => `${at(p)} ${i ? 'l' : 'm'}`).join(' ')} S` : `BT ${m.grey ? '0.4 g' : '0 g'} /${m.bold ? 'B' : 'F'} ${n(m.size * PT)} Tf ${at(m.at)} Td ${words(m.text)} Tj ET`)

export function pdf(pages: readonly Page[], paper: Paper, title: string): Uint8Array<ArrayBuffer> {
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`, box = `[0 0 ${n(paper.wide * PT)} ${n(paper.tall * PT)}]`, first = 6
  // the reader is asked not to make it smaller when it prints
  const objects = ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 2} 0 R`).join(' ')}] >>`, font('Helvetica'), font('Helvetica-Bold'), `<< /Title ${words(title)} >>`]
  pages.forEach((p, i) => {
    const s = ['1 J 1 j', ...(p.inside.length ? [`q ${at([MARGIN, MARGIN])} ${at([paper.wide - 2 * MARGIN, paper.tall - 2 * MARGIN])} re W n`, ...p.inside.map(mark), 'Q'] : []), ...p.over.map(mark)].join('\n')
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox ${box} /Resources << /Font << /F 3 0 R /B 4 0 R >> >> /Contents ${first + i * 2 + 1} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`)
  })
  let out = '%PDF-1.4\n'; const from = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at }), x = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${from.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF\n`
  return new TextEncoder().encode(out) // every letter in it is ASCII, so a place in the text is a place in the file
}
