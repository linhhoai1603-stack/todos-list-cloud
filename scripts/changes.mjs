import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const base = process.env.BASE
const all = !base || /^0+$/.test(base)
const paths = all ? ['.github/workflows/'] : execFileSync('git',
  ['diff', '--no-renames', '--name-only', '-z', base, 'HEAD'], { encoding: 'utf8' }).split('\0')
const has = pattern => paths.some(path => pattern.test(path))
const shared = has(/^(\.github\/workflows\/|scripts\/|docker-compose\.yml|\.env\.example)/)
const frontend = shared || has(/^frontend\//)
const backend = shared || has(/^(backend|postgres)\//)
const changes = { frontend, backend, app: frontend || backend, terraform: shared || has(/^terraform\//) }
for (const [key, value] of Object.entries(changes)) {
  console.log(key, value)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n')
}
