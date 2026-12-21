import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const base = process.argv[2] || 'http://127.0.0.1:18080'
const path = '/api/todos'
const title = 'Kiểm thử ' + randomUUID()

async function call(url, status, method = 'GET', data, cache) {
  const response = await fetch(base + url, {
    method,
    signal: AbortSignal.timeout(15000),
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  })
  const text = await response.text()
  assert.equal(response.status, status, method + ' ' + url + ' returned ' + response.status)
  if (cache) assert.equal(response.headers.get('x-cache'), cache)
  if (status === 204) assert.equal(text, '')
  const payload = text && JSON.parse(text)
  if (status >= 400) assert.equal(typeof payload.error, 'string')
  return payload
}

const list = (cache) => call(path, 200, 'GET', undefined, cache)
assert.deepEqual(await call('/health', 200), { postgres: true, redis: true })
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
console.log('PASS health, validation, CRUD, 404, cache invalidation, MISS and HIT')
