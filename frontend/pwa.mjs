import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'

// Portable raster version of the Daylist mark, generated during the static build.
function word(n) {
  const data = Buffer.alloc(4)
  data.writeUInt32BE(n >>> 0)
  return data
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  let crc = -1
  for (const byte of body) {
    crc ^= byte
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return Buffer.concat([word(data.length), body, word(~crc)])
}
for (const side of [192, 512]) {
  const pixels = Buffer.alloc(side * (3 * side + 1))
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const u = (x * 40) / side,
        v = (y * 40) / side
      const mark = [
        [9, 20, 7, 7],
        [16, 27, 15, -15],
      ].some(([a, b, dx, dy]) => {
        const t = Math.max(0, Math.min(1, ((u - a) * dx + (v - b) * dy) / (dx * dx + dy * dy)))
        return Math.hypot(u - a - t * dx, v - b - t * dy) < 2.25
      })
      pixels.set(mark ? [196, 250, 148] : [17, 107, 86], y * (3 * side + 1) + 1 + x * 3)
    }
  writeFileSync(
    'dist/daylist-' + side + '.png',
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', Buffer.concat([word(side), word(side), Buffer.from([8, 2, 0, 0, 0])])),
      chunk('IDAT', deflateSync(pixels)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  )
}
const assets = [
  '/index.html',
  '/manifest.webmanifest',
  '/daylist-192.png',
  '/daylist-512.png',
  ...readdirSync('dist/assets').map((f) => '/assets/' + f),
]
const worker = readFileSync('service-worker.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const asset of assets) hash.update(readFileSync('dist' + asset))
writeFileSync(
  'dist/sw.js',
  'const CACHE="daylist-' +
    hash.digest('hex').slice(0, 16) +
    '", ASSETS=' +
    JSON.stringify(assets) +
    ';\n' +
    worker,
)
