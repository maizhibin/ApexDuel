// Export Vite's local assets into an HTML file that can be opened over file://.
// Keep the regular, cacheable index.html and assets alongside the portable copy.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url))
const data = (mime, name) => `data:${mime};base64,${read(`dist/${name}`).toString('base64')}`
// A second, in-memory build keeps file:// free of module requests. Vite
// also embeds the font URLs so export does not depend on hashed file names.
const { output } = await build({
  logLevel: 'warn',
  // Offline builds already carry the original sheets. Downsample them
  // locally rather than embedding a second set of data URLs for phones.
  define: { 'import.meta.env.APEX_PORTABLE': 'true' },
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const load = (file) => {
  const asset = output.find((item) => item.fileName === file.replace(/^\.\//, ''))
  assert(asset, `Missing portable asset ${file}`)
  return asset.type === 'chunk' ? asset.code : Buffer.from(asset.source).toString('utf8')
}
const html = load('index.html')
const js = html.match(/<script [^>]*src="([^"]+\.js)"[^>]*><\/script>/)
const style = html.match(/<link [^>]*href="([^"]+\.css)"[^>]*>/)
assert(js && style, 'Cannot locate the Vite assets in the built page')

let source = load(js[1])
for (const name of ['summits', 'trees']) {
  const path = `./art/${name}.webp`
  assert(source.includes(path), `Missing reference to ${path}`)
  source = source.replaceAll(path, () => data('image/webp', path))
}
const css = load(style[1])
const libraries = ['three', '@fontsource/barlow', '@fontsource/barlow-condensed']
  .map((pkg) => `${pkg}\n${read(`node_modules/${pkg}/LICENSE`).toString('utf8')}`)
  .join('\n\n')
// Retain geographic and photographic credits when the portable copy is
// separated from the web build and the repository documentation.
const credits = [
  '© OpenStreetMap contributors • https://www.openstreetmap.org/copyright',
  'Geographic database under ODbL 1.0 • https://opendatacommons.org/licenses/odbl/1-0/',
  'Grand Prix circuits • https://github.com/maizhibin/ApexDuel/blob/main/docs/en/GRAND-PRIX.md',
  'Adapted profiles and terrain • © MASE PST Lombardia and © BEV ALS DTM/DSM 15.09.2025, DOP RGBI 2022260',
  'CC BY 4.0 • https://creativecommons.org/licenses/by/4.0/',
  '© Environment Agency copyright and/or database right 2022. All rights reserved.',
  'Contains public sector information licensed under the Open Government Licence v3.0.',
  'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
  'COG conversion by Robin Wilson / Rebalance Earth via Source Cooperative • https://source.coop/rebalance-earth/ea-dem',
  'Nordschleife • https://github.com/maizhibin/ApexDuel/blob/main/docs/en/NORDSCHLEIFE.md',
  '© GeoBasis-DE / LVermGeoRP, dl-de/by-2-0, www.lvermgeo.rlp.de [Daten bearbeitet]',
  'https://www.govdata.de/dl-de/by-2-0',
  'West Lake • https://github.com/maizhibin/ApexDuel/blob/main/docs/en/HANGZHOU-DATA.md',
  'Mapzen Terrain Tiles • https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
  'SRTM by NASA and NGA, courtesy of the U.S. Geological Survey.',
  'West Lake photographs by miyou_ 77 and Ninh Tien Dat on Pexels • https://www.pexels.com/license/',
  'Photo credits • https://github.com/maizhibin/ApexDuel/blob/main/docs/en/ART.md#west-lake-photography',
].join('\n')
const notices = `${libraries}\n\n${credits}`
const portable = html
  // A portable file must not try to launch the website at its parent directory.
  .replace(/<link rel="manifest"[^>]*>/, '')
  .replaceAll('./apple-touch-icon.png', () => data('image/png', 'apple-touch-icon.png'))
  .replaceAll('./mark.svg', () => data('image/svg+xml', 'mark.svg'))
  .replace(style[0], () => `<style>${css}</style>`)
  .replace(js[0], () => `<script type="module">${source.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace('</body>', () => `<script type="text/plain" id="notices">${notices}</script></body>`)
assert(
  output.filter((item) => item.type === 'chunk').length === 1,
  'Expected one inline JavaScript bundle',
)
assert(!/(?:src|href)="\.\/|url\(\.\.?\/|\.\/art\/\w+\.webp/.test(portable), 'Found unbundled files')
writeFileSync(new URL('../dist/NOTICE.txt', import.meta.url), notices)
writeFileSync(new URL('../dist/APEX-DUEL.html', import.meta.url), portable)
console.log(
  `Standalone game built at dist/APEX-DUEL.html (${(Buffer.byteLength(portable) / 1048576).toFixed(2)} MiB)`,
)
