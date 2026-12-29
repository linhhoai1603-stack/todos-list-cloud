// Only run against a disposable local database with Mailpit.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const base = 'http://localhost:' + Number(process.env.DAYLIST_TEST_PORT || 18080) + '/api'
const mail = 'http://localhost:' + Number(process.env.DAYLIST_MAIL_TEST_PORT || 18025) + '/api/v1'

function session() {
  let cookie = ''
  return async (path, data, status = 200, method = data ? 'POST' : 'GET') => {
    const res = await fetch(base + path, {
      method,
      headers: { cookie, 'content-type': 'application/json', 'x-daylist': '1' },
      body: data ? JSON.stringify(data) : undefined,
    })
    assert.equal(res.status, status, method + ' ' + path + ' HTTP ' + res.status)
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    return res.status === 204 ? null : res.json()
  }
}
const a = session(),
  b = session(),
  guest = session()
const creds = () => ({ username: 'planner_' + randomUUID().slice(0, 16), password: randomUUID() })
const user = creds()
await a('/auth/register', user, 201)
const member = await b('/auth/register', creds(), 201)
const group = await a('/workspaces', { name: 'QA ' + user.username })
const path = '/todos?workspace=' + group
const members = '/workspaces/' + group + '/members'
const edit = (role) => a(members, { username: member.username, role })
await b(path, null, 403)
await edit('member')
await b(members, { username: user.username, role: 'remove' }, 403)
await b(path, { title: 'Forbidden' }, 403)
const work = await a(
  path,
  {
    title: 'Review build',
    status: 'doing',
    priority: 'urgent',
    category: 'Release',
    tags: ['CI', 'AWS'],
    recurrence: 'weekly',
    due_at: '2030-01-07T05:30:00Z',
    assignee: member.id,
    remind_minutes: 15,
  },
  201,
)
assert.deepEqual(await a('/todos'), [])
assert.equal((await b(path))[0].priority, 'urgent')
const update = '/todos/' + work.id + '?workspace=' + group
await b(update, { title: 'x' }, 403, 'PATCH')
await b(update, { status: 'done' }, 200, 'PATCH')
const repeated = await a(path)
assert.equal(repeated.length, 2)
assert.equal(Date.parse(repeated[0].due_at), Date.parse('2030-01-14T05:30:00Z'))
await b(update, { status: 'todo' }, 200, 'PATCH')
await b(update, { completed: true }, 200, 'PATCH')
assert.equal((await a(path)).length, 2)
await edit('manager')
await b(update, { category: 'New' }, 200, 'PATCH')
assert.equal((await a('/activity?workspace=' + group))[0].actor, member.username)
await edit('remove')
await b(path, null, 403)
await b('/activity?workspace=' + group, null, 403)
assert.ok((await a(path)).every((t) => t.assignee === null))
console.log('PASS team isolation, assignment, three roles, recurring tasks, activity')
const email = user.username + '@example.test'
async function link(type) {
  for (let i = 0; i < 30; i++) {
    const { messages } = await (await fetch(mail + '/messages')).json()
    for (const msg of messages.filter((m) => m.To.some((t) => t.Address === email))) {
      const { Text } = await (await fetch(mail + '/message/' + msg.ID)).json()
      const match = Text.match(new RegExp('#' + type + '=([a-f0-9]{64})'))
      if (match) return match[1]
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw Error('Missing ' + type + ' email')
}
await a('/profile/email', { email }, 204)
const verify = await link('verify')
await b('/auth/confirm', { token: verify }, 400)
await a('/auth/confirm', { token: verify }, 204)
assert.equal((await a('/profile')).email, email)
await guest('/auth/forgot', { email }, 204)
const token = await link('reset')
const password = randomUUID()
await guest('/auth/confirm', { token, password }, 204)
await guest('/auth/confirm', { token, password }, 400)
await a('/auth/me', null, 401)
await guest('/auth/login', user, 401)
await guest('/auth/login', { ...user, password })
await guest('/auth/logout', {}, 204)
console.log('PASS email verification, password reset, one-time links, revoked sessions')
