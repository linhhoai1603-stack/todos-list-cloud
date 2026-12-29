import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const port = Number(process.env.DAYLIST_TEST_PORT || 18080)
const root = 'http://localhost:' + port + '/api'
async function make() {
  let cookie = ''
  const username = 'plus_' + randomUUID().slice(0, 15)
  async function call(path, data, expected = 200) {
    const r = await fetch(root + path, {
      method: data ? 'POST' : 'GET',
      headers: { cookie, 'Content-Type': 'application/json', 'X-Daylist': '1' },
      body: JSON.stringify(data),
    })
    assert.equal(r.status, expected, path + ' ' + (data?.action || '') + ' returned ' + r.status)
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    return r.json()
  }
  const { id } = await call('/auth/register', { username, password: randomUUID() }, 201)
  return {
    id,
    username,
    call,
    overview: () => call('/studio'),
    act: (action, params = {}, expected) => call('/studio', { action, ...params }, expected),
    timer: (action, params, expected) => call('/studio/focus', { action, ...params }, expected),
  }
}
const a = await make(),
  b = await make(),
  c = await make()
const team = await a.call('/workspaces', { name: 'Study circle' })
await a.call('/workspaces/' + team + '/members', { username: b.username, role: 'member' })
const privateTask = await a.call('/todos', { title: 'Private task' }, 201)
await a.timer('start', { minutes: 1 }, 400)
await b.timer('start', { minutes: 15, task: privateTask.id }, 403)
await c.timer('start', { minutes: 15, room: team }, 403)
await a.timer('start', { minutes: 25, room: team, task: privateTask.id })
await a.timer('start', { minutes: 25 }, 400)
const { id } = (await a.overview()).active
const room = '/studio/rooms/' + team
const scene = await b.call(room)
assert.equal(scene.people.length, 1)
assert.ok(!JSON.stringify(scene).includes(privateTask.title))
assert.ok(!JSON.stringify(scene).includes(privateTask.id))
await c.call(room, undefined, 403)
await b.act('rename', { room: team, name: 'Moss' }, 403)
await a.act('rename', { room: team, name: 'Moss' })
assert.equal((await b.call(room)).name, 'Moss')
await b.timer('pause', { id }, 400)
await a.timer('pause', { id })
assert.ok((await a.overview()).active.paused > 0)
await a.timer('resume', { id })
await a.timer('cancel', { id })
assert.equal((await a.overview()).trees, 0)
await a.act('decorate', { home: ['stars'] }, 400)
await a.act('decorate', { home: ['plant'] })
const visit = '/studio/friends/' + a.id
await b.call(visit, undefined, 403)
await a.act('invite', { username: b.username })
await b.call(visit, undefined, 403)
await a.act('accept', { id: b.id }, 403)
await b.act('accept', { id: a.id })
assert.deepEqual((await b.call(visit)).home, ['plant'])
await b.act('water', { id: a.id })
await b.act('water', { id: a.id }, 403)
assert.equal((await a.overview()).water, 1)
await b.act('remove', { id: a.id })
await b.call(visit, undefined, 403)
await a.act('add_habit', { title: 'Read a book' })
const habit = (await a.overview()).habits[0]
const entry = { id: habit.id, day: new Date().toISOString().slice(0, 10), offset: 0, done: true }
await b.act('check', entry, 404)
await a.act('check', entry)
await a.act('check', entry)
assert.equal((await a.overview()).habits[0].checks.length, 1)
await a.act('check', { ...entry, day: '2099-10-01' }, 400)
await a.act('archive', { id: entry.id, archived: true })
await a.act('check', entry, 404)
const draft = { owner: a.id, receipt: randomUUID(), title: 'One offline task' }
await b.call('/offline', draft, 403)
await Promise.all([a.call('/offline', draft), a.call('/offline', draft)])
assert.equal((await a.call('/todos')).filter((v) => v.title === draft.title).length, 1)
console.log(
  'PASS Studio privacy, rooms, timers, invites, watering, home, habits and idempotent offline sync.',
)
