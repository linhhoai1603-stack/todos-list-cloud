// Run only on the local Compose test stack. No external requests.
import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
const base = 'http://localhost:' + Number(process.env.DAYLIST_TEST_PORT || 18080) + '/api'
const creds = () => ({ username: 'qa_' + randomUUID().slice(0, 18), password: randomUUID() })
function client() {
  let cookie = ''
  return async (path, data, expected = 200, method = data ? 'POST' : 'GET') => {
    const r = await fetch(base + path, {
      method,
      headers: { cookie, 'x-daylist': '1', 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
    assert.equal(r.status, expected, method + ' ' + path + ' got ' + r.status)
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    return r.status === 204 ? null : r.json()
  }
}
const owner = client(),
  member = client(),
  outsider = client()
const user = creds()
await owner('/auth/register', user, 201)
const person = await member('/auth/register', creds(), 201)
await outsider('/auth/register', creds(), 201)
const group = await owner('/workspaces', { name: 'Review' })
const suffix = '?workspace=' + group
const members = '/workspaces/' + group + '/members'
await owner(members, { username: person.username, role: 'member' })
const task = {
  title: 'Review deployment',
  description: '**Review**',
  checklist: [{ title: 'Check status', done: true }],
  due_at: new Date().toISOString(),
  recurrence: 'daily',
  assignee: person.id,
}
const saved = await owner('/todos' + suffix, task, 201)
const path = '/todos/' + saved.id
const thread = path + '/comments' + suffix
assert.equal((await member('/agenda'))[0].id, saved.id)
await owner(thread, { body: '@' + person.username + ' please review' })
assert.equal((await member(thread))[0].author, user.username)
await outsider(thread, undefined, 403)
await outsider(thread, { body: 'blocked' }, 403)
const notice = await member('/notifications')
assert.equal(notice.length, 2)
assert.equal(notice[0].reason, 'nhắc đến bạn')
await member('/notifications', {})
assert.ok((await member('/notifications')).every((n) => n.seen))
await member(path + suffix, { checklist: [] }, 403, 'PATCH')
await member(path + suffix, { status: 'done' }, 200, 'PATCH')
const next = (await owner('/todos' + suffix)).find((t) => t.id !== saved.id)
assert.equal(next.description, task.description)
assert.equal(next.checklist[0].done, false)
await owner(path + suffix, undefined, 204, 'DELETE')
await member(thread, undefined, 404)
await member('/trash' + suffix, undefined, 403)
await member(path + '/restore' + suffix, {}, 403)
assert.equal((await owner('/trash' + suffix))[0].id, saved.id)
await owner(path + '/restore' + suffix, {})
assert.equal((await member(thread)).length, 1)
// Restoring or reopening the same task cannot transfer the flower to a second actor.
await owner(path + suffix, { status: 'todo' }, 200, 'PATCH')
await owner(path + suffix, { completed: true }, 200, 'PATCH')
assert.equal((await member('/garden')).total, 1)
assert.equal((await owner('/garden')).total, 0)
await member('/todos/' + next.id + suffix, { completed: true }, 200, 'PATCH')
assert.equal((await member('/garden')).total, 2)
await owner(members, { username: person.username, role: 'remove' })
assert.deepEqual(await member('/notifications'), [])
assert.deepEqual(await member('/agenda'), [])
await member(thread, undefined, 403)
const solo = await owner('/todos', { title: 'private' }, 201)
await owner('/todos')
await owner('/todos/' + solo.id, undefined, 204, 'DELETE')
assert.deepEqual(await owner('/todos'), [])
await member('/todos/' + solo.id + '/restore', {}, 404)
await owner('/todos/' + solo.id + '/restore', {})
assert.equal((await owner('/todos'))[0].id, solo.id)
const garden = '/garden'
const outfit = { name: 'Bắp', pet: 'pup', item: 'scarf' }
await client()(garden, undefined, 401)
await owner(garden, outfit, 400, 'PATCH')
await owner(garden, { ...outfit, total: 20 }, 400, 'PATCH')
await Promise.all(
  [true, true].map((completed) => owner('/todos/' + solo.id, { completed }, 200, 'PATCH')),
)
const awarded = await owner(garden, outfit, 200, 'PATCH')
assert.equal(awarded.total, 1)
assert.equal(awarded.recent.length, 1)
assert.equal(awarded.item, 'scarf')
assert.equal((await owner(garden)).name, outfit.name)
await owner(garden, { ...outfit, name: '   ' }, 400, 'PATCH')
assert.equal((await member(garden)).total, 2)
assert.equal((await outsider(garden)).total, 0)
assert.equal((await outsider(garden)).item, 'leaf')
console.log('PASS: garden authorization, single award, team attribution, recurrence and wardrobe')
console.log(
  'PASS comments, mentions, notifications, membership removal, agenda, recurring checklist and trash',
)

// Independent TOTP client for a newly generated test account.
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const hash = createHmac('sha1', key).update(counter).digest()
  return String((hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0')
}
assert.equal((await owner('/auth/options')).mfa, true, 'Generate MFA_KEY before running tests')
const old = client()
await old('/auth/login', user)
const mfa = '/profile/mfa'
const { secret } = await owner(mfa, { action: 'start', password: user.password })
const code = totp(secret)
const { recovery } = await owner(mfa, { action: 'enable', password: user.password, code })
assert.equal(recovery.length, 32)
await old('/auth/me', undefined, 401)
await old('/auth/login', user, 401)
await old('/auth/login', { ...user, code }, 401)
await old('/auth/login', { ...user, code: recovery })
await owner('/auth/login', { ...user, code: recovery }, 401)
console.log('PASS TOTP enrollment, replay protection, old session revocation and one-time recovery')
