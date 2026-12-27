// Regenerate the network-optimised WebP files after changing a source
// sheet. Requires libwebp (cwebp). Ordinary builds use the checked-in files.
import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { solid } from '../src/render/graphics.ts'
import { lakeMaterials } from '../src/render/west-lake-loop.ts'

const output = new URL('../src/art/lake-touch/', import.meta.url)
mkdirSync(output, { recursive: true })
const sheets = new Map()
lakeMaterials(false, (url, _, options = {}) => {
  const size = (options.limit ?? 512) * (options.quadrant === undefined ? 1 : 2)
  const source = fileURLToPath(url)
  sheets.set(source, Math.max(size, sheets.get(source) ?? 0))
  return solid()
})
let full = 0,
  mobile = 0
for (const [source, size] of sheets) {
  const name = basename(source)
  const dest = fileURLToPath(new URL(name, output))
  execFileSync('cwebp', [
    '-quiet',
    '-m',
    '6',
    '-q',
    '81',
    '-alpha_q',
    '82',
    '-resize',
    String(size),
    '0',
    source,
    '-o',
    dest,
  ])
  full += statSync(source).size
  mobile += statSync(dest).size
}
console.log(`${sheets.size} lake textures, ${full} bytes original, ${mobile} bytes mobile`)
