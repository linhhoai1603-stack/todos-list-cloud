import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const base = process.argv[2] || 'http://127.0.0.1:18080'
const path = '/api/todos'
const title = 'Kiểm thử ' + randomUUID()
let cookie = ''
const credentials = () => ({ username: 'test_' + randomUUID().slice(0, 18), password: randomUUID() })
const alice = credentials()
const bob = credentials()

async function call(url, status, method = 'GET', data, cache) {
  const response = await fetch(base + url, {
    method,
    signal: AbortSignal.timeout(15000),
    headers: { 'X-Daylist': '1', ...(cookie && {cookie}), ...(data && { 'Content-Type': 'application/json' }) },
    body: data ? JSON.stringify(data) : undefined,
  })
  const text = await response.text()
  assert.equal(response.status, status, method + ' ' + url + ' returned ' + response.status)
  const issued = response.headers.get('set-cookie')
  if (issued) {
    assert.match(issued, /HttpOnly/i)
    assert.match(issued, /SameSite=Lax/i)
    cookie = issued.split(';')[0]
  }
  if (cache) assert.equal(response.headers.get('x-cache'), cache)
  if (status === 204) assert.equal(text, '')
  const payload = text && JSON.parse(text)
  if (status >= 400) assert.equal(typeof payload.error, 'string')
  return payload
}

const list = (cache) => call(path, 200, 'GET', undefined, cache)
assert.deepEqual(await call('/health', 200), { postgres: true, redis: true })
await call(path, 401)
await call('/api/auth/me', 401)
assert.equal((await fetch(base + '/api/auth/logout', {method: 'POST'})).status, 403)
await call('/api/auth/register', 400, 'POST', {...alice, password: 'short'})
const account = await call('/api/auth/register', 201, 'POST', alice)
assert.equal(account.username, alice.username)
assert.deepEqual(await call('/api/auth/me', 200), account)
await call('/api/auth/register', 409, 'POST', alice)
const revoked = cookie
await call('/api/auth/logout', 204, 'POST')
cookie = revoked
await call(path, 401)
await call('/api/auth/login', 401, 'POST', {...alice, password: randomUUID()})
assert.deepEqual(await call('/api/auth/login', 200, 'POST', alice), account)
assert.notEqual(cookie, revoked)
await call(path, 400, 'POST', { title: '  ' })
await call(path, 400, 'POST', { title: 'ở'.repeat(256) })
await call(path + '/bad-id', 400, 'PATCH', { completed: true })
await call(path + '/' + randomUUID(), 404, 'DELETE')
await list()
await list('HIT')

const created = await call(path, 201, 'POST', { title: '  ' + title + ' ' })
const url = path + '/' + created.id
try {
  assert.equal(created.completed, false)
  assert.equal(created.title, title)
  assert.ok(Date.parse(created.created_at))
  assert.deepEqual(
    (await list('MISS')).find((t) => t.id === created.id),
    created,
  )
  const aliceCookie = cookie
  try {
    cookie = ''
    await call('/api/auth/register', 201, 'POST', bob)
    assert.deepEqual(await list('MISS'), [])
    assert.deepEqual(await list('HIT'), [])
    await call(url, 404, 'PATCH', { completed: true })
    await call(url, 404, 'DELETE')
    await call('/api/auth/logout', 204, 'POST')
  } finally {
    cookie = aliceCookie
  }
  await call(url, 400, 'PATCH', {})
  await call(url, 400, 'PATCH', { title: null })
  await call(url, 400, 'PATCH', { completed: 'yes' })
  await list('HIT')
  const renamed = await call(url, 200, 'PATCH', { title: title + ' ✓' })
  assert.equal(renamed.title, title + ' ✓')
  assert.equal(renamed.completed, false)
  await list('MISS')
  const updated = await call(url, 200, 'PATCH', { completed: true })
  assert.equal(updated.completed, true)
  assert.equal(updated.title, renamed.title)
  assert.deepEqual(
    (await list('MISS')).find((t) => t.id === created.id),
    updated,
  )
  await list('HIT')
} finally {
  await call(url, 204, 'DELETE')
}
assert.ok(!(await list('MISS')).some((t) => t.id === created.id))
await list('HIT')
await call(url, 404, 'PATCH', { title })
await call('/api/auth/logout', 204, 'POST')
await call('/api/auth/me', 401)
console.log('PASS login, logout, session revocation, user isolation, health, validation, CRUD, cache MISS/HIT')
