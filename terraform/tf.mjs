// Local Terraform wrapper. Pass the RDS password only to the child process.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const root = new URL('../', import.meta.url)
const envFile = new URL('.env', root)
const binary = fileURLToPath(new URL('.local/tfbin/terraform.exe', root))
const env = { ...process.env }
const args = process.argv.slice(2)
const command = process.platform === 'win32' && existsSync(binary) ? binary : 'terraform'

if (['apply', 'plan', 'destroy', 'refresh'].includes(args[0]) && !env.TF_VAR_database_password) {
  const password = env.RDS_PASSWORD || (existsSync(envFile) && parseEnv(readFileSync(envFile, 'utf8')).RDS_PASSWORD)
  if (password) env.TF_VAR_database_password = password
}
delete env.RDS_PASSWORD
const child = spawnSync(command, args, {
  cwd: fileURLToPath(new URL('.', import.meta.url)),
  stdio: 'inherit',
  env,
})
if (child.error) throw child.error
process.exitCode = child.status ?? 1
