// Explicit opt-in for existing local installs. Never print or rotate secrets.
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs'
const root = new URL('../', import.meta.url)
const env = new URL('.env', root)
const text = readFileSync(env, 'utf8')
const random = () => randomBytes(32).toString('hex')
for (const key of ['MFA_KEY', 'GRAFANA_PASSWORD']) {
  const match = text.match(new RegExp('^\\s*(?:export\\s+)?' + key + '\\s*=([^\\r\\n]*)', 'm'))
  if (!match) {
    appendFileSync(env, '\n' + key + '=' + random() + '\n')
    console.log('Added ' + key)
  } else if (!match[1].trim()) {
    console.warn(key + ' is explicitly empty. Set it manually before enabling this feature.')
  }
}
mkdirSync(new URL('.local/', root), { recursive: true })
const path = new URL('.local/restic-password',root)
if (!existsSync(path)) {
  writeFileSync(path, random() + '\n', { mode: 0o600, flag: 'wx' })
  console.log('Created .local/restic-password for a NEW repository. Existing backups require the original password.')
}
