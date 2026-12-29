import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { url } from './local'

test.beforeEach(async ({ page }) => {
  const response = await page.request.post(url + '/api/auth/register', {
    headers: { 'X-Daylist': '1' },
    data: { username: 'studio_' + randomUUID().slice(0, 14), password: randomUUID() },
  })
  expect(response.status()).toBe(201)
  await page.goto(url)
  await expect(page.getByRole('button', { name: 'Tập trung', exact: true })).toBeVisible()
})

test('focus, habits, home, weekly image, local planning and English', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await button('Tập trung').click()
  await button('15 phút').click()
  await button('Bắt đầu').click()
  await button('Tạm dừng').click()
  await expect(button('Tiếp tục')).toBeVisible()
  await page.reload()
  await page.locator('.studio-dock button').nth(1).click()
  await button('Tiếp tục').click()
  page.once('dialog', (d) => d.accept())
  await button('Dừng').click()
  await expect(button('Bắt đầu')).toBeVisible()
  await button('Thói quen').click()
  await page.getByLabel('Thói quen mới').fill('Tập vẽ')
  await button('Thêm thói quen').click()
  const check = page.locator('.habit-week button').last()
  await check.click()
  await expect(check).toHaveAttribute('aria-pressed', 'true')
  await button('Nhà thú cưng').click()
  await button('Cây xanh').click()
  await expect(button('Cây xanh')).toHaveAttribute('aria-pressed', 'true')
  await button('Tổng kết').click()
  const png = page.waitForEvent('download')
  await button('Tải tổng kết').click()
  expect((await png).suggestedFilename()).toBe('daylist-wrapped.png')
  await button('Trợ lý').click()
  await page.getByLabel('Bạn muốn làm gì?').fill('Thứ sáu 8 giờ tối học Docker')
  await button('Phân tích').click()
  await expect(page.getByLabel('Thời hạn dự kiến')).toHaveValue(/T20:00$/)
  await button('Chia nhỏ theo mẫu').click()
  await button('Thêm vào kế hoạch').click()
  await expect(page.getByText('Đã thêm vào danh sách cá nhân.')).toBeVisible()
  await button('Tiện ích').click()
  const ics = page.waitForEvent('download')
  await button('Tải lịch .ics').click()
  expect((await ics).suggestedFilename()).toBe('daylist.ics')
  await button('English').click()
  await expect(button('Focus')).toBeVisible()
  await expect(page.getByText('học Docker', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('installed shell survives reload and syncs an offline draft only once', async ({
  page,
  context,
}) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.getByRole('button', { name: 'Tiện ích' }).click()
  await page.getByLabel('Cho phép làm việc ngoại tuyến').check()
  await context.setOffline(true)
  await page.reload()
  const field = page.getByLabel('Việc mới ngoại tuyến')
  await field.fill('Viết nhật ký offline')
  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await page.reload()
  await expect(page.getByText('Viết nhật ký offline')).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole('checkbox', { name: 'Viết nhật ký offline' })).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Viết nhật ký offline' })).toHaveCount(1)
})

test('edited plans stay visible offline and separate tabs keep both drafts', async ({
  page,
  context,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Tiện ích').click()
  await page.getByLabel('Cho phép làm việc ngoại tuyến').check()
  await button('Trợ lý').click()
  await page.getByLabel('Bạn muốn làm gì?').fill('Mua hoa mai lúc 8 giờ 30 phút sáng')
  await button('Phân tích').click()
  const field = page.getByRole('textbox', { name: 'Công việc', exact: true })
  await expect(field).toHaveValue('Mua hoa mai')
  await expect(page.getByLabel('Thời hạn dự kiến')).toHaveValue(/T08:30$/)
  await field.clear()
  await expect(button('Thêm vào kế hoạch')).toBeDisabled()
  await field.fill('Học vẽ')
  await button('Thêm vào kế hoạch').click()
  await expect(page.getByText('Đã thêm vào danh sách cá nhân.')).toBeVisible()
  await expect(page.getByText('Học vẽ', { exact: true })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('Việc cá nhân đã lưu')).toBeVisible()
  await expect(page.getByText('Học vẽ', { exact: true })).toBeVisible()
  await context.setOffline(false)
  await expect(button('Tài khoản')).toBeVisible()
  const other = await context.newPage()
  await other.goto(url)
  await expect(other.getByRole('button', { name: 'Tài khoản', exact: true })).toBeVisible()
  await context.setOffline(true)
  await Promise.all(
    [page, other].map(async (p, n) => {
      await p.getByLabel('Việc mới ngoại tuyến').fill('Bản nháp ' + n)
      await p.getByRole('button', { name: 'Lưu nháp' }).click()
    }),
  )
  for (const p of [page, other]) await expect(p.getByText('Chờ đồng bộ · 2')).toBeVisible()
  await context.setOffline(false)
  for (const n of [0, 1]) {
    await expect(page.getByRole('checkbox', { name: 'Bản nháp ' + n })).toHaveCount(1)
  }
  await other.close()
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /Bản nháp/ })).toHaveCount(2)
})

test('optional integrations use explicit actions and mock providers only', async ({
  page,
  context,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  let saved = false
  let sent = 0
  await context.route('https://**/*', async (route) => {
    const req = route.request()
    const addr = new URL(req.url())
    if (addr.hostname === 'accounts.google.com') {
      await route.fulfill({
        contentType: 'application/javascript',
        body: "window.google={accounts:{oauth2:{initTokenClient:({callback})=>({requestAccessToken:()=>callback({access_token:'mock'})})}}}",
      })
    } else if (addr.hostname === 'www.googleapis.com') {
      if (req.method() === 'POST') {
        expect(req.postDataJSON().summary).toBe('học Docker')
        saved = true
      }
      await route.fulfill({
        status: saved ? 200 : 404,
        json: { summary: 'Workshop', start: { dateTime: new Date().toISOString() } },
      })
    } else await route.abort()
  })
  await page.route('**/api/auth/options', (route) =>
    route.fulfill({ json: { calendar: 'mock', ai: true, push: 'mock' } }),
  )
  await page.route('**/api/studio/plan', (route) => {
    expect(route.request().postDataJSON()).toEqual({ goal: 'học Docker', english: false })
    return route.fulfill({ json: ['Demo step'] })
  })
  await page.route('**/api/push', (route) => {
    sent += 1
    return route.fulfill({ json: true })
  })
  await page.evaluate(() => {
    Object.defineProperty(Notification, 'requestPermission', { value: async () => 'granted' })
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
      value: async () => ({
        pushManager: {
          getSubscription: async () => null,
          subscribe: async () => ({ endpoint: 'https://example.invalid/mock' }),
        },
      }),
    })
  })
  await button('Trợ lý').click()
  await page.getByLabel('Bạn muốn làm gì?').fill('học Docker ngày mai')
  await button('Phân tích').click()
  await button('Gửi tiêu đề cho AI').click()
  await expect(page.locator('textarea')).toHaveValue('Demo step')
  await button('Thêm vào kế hoạch').click()
  await expect(page.getByText('Đã thêm vào danh sách cá nhân.')).toBeVisible()
  await button('Tiện ích').click()
  expect(sent).toBe(0)
  await button('Bật thông báo').click()
  await expect(button('Tắt thông báo')).toBeVisible()
  expect(sent).toBe(1)
  await button('Nạp Google Calendar').click()
  await button('Gửi lên Google').click()
  await expect(page.getByText('Đã đồng bộ sự kiện.')).toBeVisible()
  expect(saved).toBe(true)
  page.once('dialog', (d) => d.accept())
  await button('Lấy thay đổi từ Google').click()
  await expect(page.getByLabel('Việc đồng bộ')).toContainText('Workshop')
})

test('personal daily list saves unique lines, waits until midnight and can be disabled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const lines = page.getByLabel('Mỗi dòng một việc')
  await button('Hằng ngày').click()
  await lines.fill('Đọc sách\n Đi bộ \nĐọc sách')
  await button('Lưu lịch').click()
  await expect(lines).toBeHidden()
  await page.reload()
  await button('Hằng ngày').click()
  await expect(lines).toHaveValue('Đọc sách\nĐi bộ')
  await lines.clear()
  await button('Tắt lịch').click()
  await expect(lines).toBeHidden()
  await expect(page.locator('.task')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  expect(await (await page.request.get(url + '/api/daily')).json()).toEqual([])
})

test('quick entry keeps focus and navigation leaves the first task visible', async ({ page }) => {
  const entry = page.getByLabel('Việc mới', { exact: true })
  await entry.fill('Mua hoa')
  await entry.press('Enter')
  const task = page.locator('.task').first()
  await expect(task).toContainText('Mua hoa')
  await expect(entry).toBeFocused()
  const rail = page.locator('.studio-dock')
  await expect(rail).toBeVisible()
  expect(await task.evaluate((el) => el.getBoundingClientRect().left)).toBeGreaterThanOrEqual(
    await rail.evaluate((el) => el.getBoundingClientRect().right),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  const bar = page.locator('.phone-bar')
  await expect(bar).toBeVisible()
  expect(await task.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(
    await bar.evaluate((el) => el.getBoundingClientRect().top),
  )
  await bar.getByText('Khác').click()
  await page.getByRole('button', { name: 'Thói quen', exact: true }).click()
  const day = page.locator('.heat-grid button[tabindex="0"]')
  await day.focus()
  await page.keyboard.press('Tab')
  await expect(day).not.toBeFocused()
})

test('custom routine, reusable template, quick capture and independent time blocks', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Hằng ngày').click()
  await page.getByLabel('Mỗi dòng một việc').fill('Đi bộ\nTưới cây')
  await button('CN').click()
  await page.getByLabel('Giờ tạo').fill('06:30')
  await page.getByLabel(/Chuyển việc chưa xong/).check()
  await button('Lưu lịch').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await button('Hằng ngày').click()
  await expect(button('CN')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByLabel('Giờ tạo')).toHaveValue('06:30')
  await page.getByText(/Mẫu công việc/).click()
  await page.getByPlaceholder('Tên mẫu').fill('Buổi sáng')
  await button('Lưu mẫu').click()
  await button('Thêm ngay').click()
  await expect(page.locator('.task')).toHaveCount(2)
  const field = page.getByLabel('Việc mới', { exact: true })
  await field.fill('Học AWS lúc 8h tối mai')
  await field.press('Enter')
  await expect(page.getByRole('checkbox', { name: 'Học AWS', exact: true })).toBeVisible()
  await button('Lịch').click()
  await page.getByText('Xếp lịch 30 phút').click()
  await page.getByLabel('Việc cần xếp').selectOption({ label: 'Học AWS' })
  await button('07:30').click()
  await expect(page.getByRole('button', { name: /07:30.*Học AWS/ })).toBeVisible()
  const todos = await (await page.request.get(url + '/api/todos')).json()
  expect(
    new Date(todos.find((x: { title: string }) => x.title === 'Học AWS').due_at).getHours(),
  ).toBe(20)
})

test('one bloom funds a permanent island purchase, moving it is free', async ({ page }) => {
  const entry = page.getByLabel('Việc mới', { exact: true })
  await entry.fill('Chăm cây')
  await entry.press('Enter')
  const task = page.getByRole('checkbox', { name: 'Chăm cây' })
  await task.click()
  await expect(task).toBeChecked()
  await page.getByRole('button', { name: 'Nhà thú cưng', exact: true }).click()
  await expect(page.getByText('10 DayCoin', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Dừa biển.*Mua/ }).click()
  await expect(page.getByText('0 DayCoin', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '2', exact: true }).click()
  await page.getByRole('button', { name: /Dừa biển.*Đặt vào ô/ }).click()
  await expect(page.getByText('Cất Dừa biển')).toBeVisible()
  expect((await (await page.request.get(url + '/api/island')).json()).items).toEqual([
    { item: 'palm', position: 1 },
  ])
})
