import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
test('checklist, Markdown, live comments, calendar and trash', async ({ page, context }) => {
  const url = 'http://localhost:18080'
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto(url)
  await button('Tạo tài khoản').click()
  await page.locator('#username').fill('live_' + randomUUID().slice(0, 16))
  await page.locator('#password').fill(randomUUID())
  await button('Đăng ký').click()
  await page.getByLabel('Việc mới').fill('Duyệt bản mới')
  await button('Chi tiết').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Mô tả Markdown').fill('**Xem log**')
  await button('+ Thêm việc con').click()
  await dialog.getByLabel('Việc con 1', { exact: true }).fill('Xem API')
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  await dialog.getByLabel('Hạn hoàn thành').fill(date.toISOString().slice(0, 16))
  await button('Lưu công việc').click()
  await button('Trao đổi Duyệt bản mới').click()
  await expect(dialog.locator('strong')).toHaveText('Xem log')
  await dialog.getByLabel('Xem API').click()
  await expect(dialog.getByLabel('Xem API')).toBeChecked()
  await expect(page.getByText(/100%/)).toBeVisible()
  const second = await context.newPage()
  const live = second.waitForEvent('websocket', {
    predicate: (ws) => ws.url().endsWith('/api/events'),
  })
  await second.goto(url)
  const ws = await live
  await second.getByRole('button', { name: 'Trao đổi Duyệt bản mới' }).click()
  const incoming = ws.waitForEvent('framereceived', {
    predicate: (frame) => frame.payload === 'refresh',
  })
  await dialog.getByLabel('Bình luận mới').fill('Sẵn sàng!')
  await button('Gửi bình luận').click()
  await incoming
  await expect(second.getByText('Sẵn sàng!')).toBeVisible()
  await second.close()
  await dialog.getByRole('button', { name: 'Đóng' }).click()
  await button('Ngày của tôi').click()
  await expect(page.getByText('Duyệt bản mới', { exact: true })).toBeVisible()
  await button('Lịch').click()
  await expect(page.locator('.month span')).toHaveText('Duyệt bản mới')
  await button('Danh sách').click()
  await button('Xóa').click()
  await button('Xóa việc').click()
  await expect(page.getByText('Chưa có việc nào')).toBeVisible()
  await button('Thùng rác').click()
  await button('Khôi phục').click()
  await expect(page.getByText('Thùng rác trống.')).toBeVisible()
  await button('Danh sách').click()
  await expect(page.getByText('Duyệt bản mới', { exact: true })).toBeVisible()
})
test('a teammate receives a mention and loses access when removed', async ({ browser }) => {
  const baseURL = 'http://localhost:18080'
  const a = await browser.newContext({ baseURL })
  const b = await browser.newContext({ baseURL })
  try {
    const headers = { 'X-Daylist': '1' }
    const join = async (ctx: typeof a) => {
      const username = 'team_' + randomUUID().slice(0, 16)
      const response = await ctx.request.post('/api/auth/register', {
        headers,
        data: { username, password: randomUUID() },
      })
      expect(response.status()).toBe(201)
      return username
    }
    await join(a)
    const username = await join(b)
    const group = await (
      await a.request.post('/api/workspaces', { headers, data: { name: 'Studio' } })
    ).json()
    const change = (role: string) =>
      a.request.post('/api/workspaces/' + group + '/members', { headers, data: { username, role } })
    expect((await change('member')).ok()).toBeTruthy()
    const suffix = '?workspace=' + group
    const task = await (
      await a.request.post('/api/todos' + suffix, { headers, data: { title: 'Đánh giá' } })
    ).json()
    const page = await b.newPage()
    await page.goto('/')
    await page.getByLabel('Không gian làm việc').selectOption(group)
    await expect(page.getByText('Đánh giá', { exact: true })).toBeVisible()
    const send = await a.request.post('/api/todos/' + task.id + '/comments' + suffix, {
      headers,
      data: { body: '@' + username + ' cần góp ý' },
    })
    expect(send.ok()).toBeTruthy()
    await expect(page.locator('.alert-count')).toHaveText('1')
    await page.getByRole('button', { name: 'Thông báo' }).click()
    await page.getByRole('button', { name: /nhắc đến bạn/ }).click()
    await expect(page.getByText('cần góp ý', { exact: false })).toBeVisible()
    expect((await change('remove')).ok()).toBeTruthy()
    await expect(page.getByLabel('Không gian làm việc')).toHaveValue('')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    await a.close()
    await b.close()
  }
})
