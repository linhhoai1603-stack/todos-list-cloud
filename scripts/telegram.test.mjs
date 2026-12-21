import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatReport, send } from './telegram.mjs'

const run = {
  name: 'CI', event: 'pull_request', conclusion: 'failure', head_sha: 'abc123456',
  run_number: 7, id: 123, run_attempt: 2, pull_requests: [{ number: 11 }],
  run_started_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:01:09Z',
}

test('PR failures show steps and attempt, never render arbitrary HTML', () => {
  const report = formatReport('org/repo', run, [
    { name: 'lint', conclusion: 'success' },
    { name: 'build', conclusion: 'failure', steps: [{ name: '<b>bad</b> & test', conclusion: 'failure' }] },
    { name: 'publish', conclusion: 'skipped' },
  ])
  for (const expected of ['PR #11', 'abc1234', '1 phút 9 giây', '✅', '❌', 'Bỏ qua',
    '&lt;b&gt;bad&lt;/b&gt; &amp; test', 'actions/runs/123/attempts/2']) {
    assert.ok(report.includes(expected), expected)
  }
})

test('send a single request to the configured chat only', async () => {
  await send('123:test', '-10012', 'CI', async (url, options) => {
    assert.equal(url, 'https://api.telegram.org/bot123:test/sendMessage')
    assert.equal(JSON.parse(options.body).chat_id, '-10012')
    assert.equal(options.redirect, 'error')
    return Response.json({ ok: true })
  })
})

test('HTTP and network errors never print token or chat ID', async () => {
  for (const request of [async () => Response.json({ok:false}, {status:403}), async url => { throw new Error(url) }]) {
    await assert.rejects(send('123:test', '4567', 'CI', request), error => {
      assert.doesNotMatch(error.message, /123:test|4567/)
      return true
    })
  }
})
