import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
const env = template.replace(
  /^(POSTGRES_PASSWORD|APP_DB_PASSWORD|REDIS_PASSWORD|MFA_KEY)=$/gm,
  (_, key) => key + '=' + randomBytes(32).toString('hex'),
)

try {
  writeFileSync(new URL('../.env', import.meta.url), env, { flag: 'wx', mode: 0o600 })
  console.log('Created .env')
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  console.log('Keeping existing .env')
}
